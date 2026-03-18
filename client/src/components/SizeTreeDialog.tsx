import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { HardDrive, Loader2 } from "lucide-react";
import type { UsageTreeNode } from "@shared/routes";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useDrives } from "@/hooks/use-drives";
import { fetchUsageTreeWithHidden, moveItemsToTrash, useUsageTree } from "@/hooks/use-files";
import { useSettings } from "@/hooks/use-settings";
import { FolderTreePanel } from "@/components/FolderTreePanel";
import { t, type AppLanguage } from "@/lib/i18n";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface SizeTreeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  language?: string;
}

export function SizeTreeDialog({ open, onOpenChange, language: appLanguage }: SizeTreeDialogProps) {
  const { data: settings } = useSettings();
  const language: AppLanguage | undefined = appLanguage === "pl" ? "pl" : settings?.language === "pl" ? "pl" : "en";
  const { data: drives, isLoading: drivesLoading } = useDrives();
  const [selectedDrive, setSelectedDrive] = useState<string | null>(null);
  const [showHiddenInTree, setShowHiddenInTree] = useState(true);
  const [treeRoot, setTreeRoot] = useState<UsageTreeNode | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    path: string;
    name: string;
    kind: "file" | "directory";
    isImportant: boolean;
  } | null>(null);

  const { data: usageTreeData, isLoading: usageLoading, refetch } = useUsageTree(selectedDrive ?? undefined, 3, showHiddenInTree);

  const refreshTree = async () => {
    await refetch();
  };

  const mergeWithExistingTree = (existingNode: UsageTreeNode, incomingNode: UsageTreeNode): UsageTreeNode => {
    if (existingNode.path !== incomingNode.path) return incomingNode;

    const existingByPath = new Map(existingNode.children.map((child) => [child.path, child]));
    const mergedChildren = incomingNode.children.map((child) => {
      const existingChild = existingByPath.get(child.path);
      return existingChild ? mergeWithExistingTree(existingChild, child) : child;
    });

    // Background refresh is intentionally shallow, so keep already-loaded descendants
    // when incoming nodes omit them due depth/limit constraints.
    if (incomingNode.kind === "directory" && (incomingNode.hasMoreChildren || incomingNode.children.length === 0)) {
      for (const oldChild of existingNode.children) {
        const alreadyMerged = mergedChildren.some((mergedChild) => mergedChild.path === oldChild.path);
        if (!alreadyMerged) {
          mergedChildren.push(oldChild);
        }
      }
    }

    return {
      ...incomingNode,
      children: mergedChildren,
    };
  };

  useEffect(() => {
    if (!open) {
      setSelectedDrive(null);
      setTreeRoot(null);
      setShowHiddenInTree(true);
    }
  }, [open]);

  useEffect(() => {
    if (usageTreeData?.root) {
      setTreeRoot((prev) => {
        if (!prev) return usageTreeData.root;
        return mergeWithExistingTree(prev, usageTreeData.root);
      });
    }
  }, [usageTreeData]);

  useEffect(() => {
    if (!open || !selectedDrive) return;

    let debounceId: number | null = null;
    const scheduleRefresh = () => {
      if (debounceId !== null) return;
      debounceId = window.setTimeout(() => {
        debounceId = null;
        void refreshTree();
      }, 350);
    };

    const source = new EventSource(`/api/files/watch?path=${encodeURIComponent(selectedDrive)}`, {
      withCredentials: true,
    });

    source.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as { type?: string };
        if (payload.type === "change") {
          scheduleRefresh();
        }
      } catch {
        // Ignore malformed SSE payloads.
      }
    };

    const onFocus = () => {
      void refreshTree();
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void refreshTree();
      }
    };

    // Fallback in case nested changes are not captured by fs.watch on current platform.
    const fallbackPollId = window.setInterval(() => {
      void refreshTree();
    }, 12000);

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      source.close();
      if (debounceId !== null) {
        window.clearTimeout(debounceId);
      }
      window.clearInterval(fallbackPollId);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [open, selectedDrive, refetch]);

  const mergeSubtree = (node: UsageTreeNode, targetPath: string, replacement: UsageTreeNode): UsageTreeNode => {
    if (node.path === targetPath) return replacement;
    if (node.children.length === 0) return node;
    return {
      ...node,
      children: node.children.map((child) => mergeSubtree(child, targetPath, replacement)),
    };
  };

  const loadChildren = async (nodePath: string) => {
    try {
      const result = await fetchUsageTreeWithHidden(nodePath, 2, showHiddenInTree);
      setTreeRoot((prev) => {
        if (!prev) return result.root;
        return mergeSubtree(prev, nodePath, result.root);
      });
    } catch {
      // Keep existing tree if subtree fetch fails
    }
  };

  const isImportantPath = (targetPath: string): boolean => {
    const criticalRoots = [
      "/",
      "/boot",
      "/etc",
      "/usr",
      "/bin",
      "/sbin",
      "/lib",
      "/lib64",
      "/var",
      "/home",
    ];
    if (criticalRoots.includes(targetPath)) return true;

    // If deleting currently analyzed root (drive/root folder), treat as important.
    if (selectedDrive && targetPath === selectedDrive) return true;

    const depth = targetPath.split("/").filter(Boolean).length;
    return depth <= 1;
  };

  const requestDeleteNode = (path: string, kind: "file" | "directory", name: string) => {
    setPendingDelete({
      path,
      kind,
      name,
      isImportant: isImportantPath(path),
    });
  };

  const confirmDeleteNode = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    try {
      await moveItemsToTrash([pendingDelete.path]);
      await refetch();
      if (selectedDrive && pendingDelete.path !== selectedDrive) {
        await loadChildren(selectedDrive);
      }
      setPendingDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const dialogBackgroundStyle = useMemo<CSSProperties>(() => {
    const style = settings?.backgroundStyle || "default";
    const backgroundColor = "hsl(var(--background))";

    if (style === "ocean") {
      return {
        backgroundColor,
        backgroundImage:
          "radial-gradient(circle at 18% 15%, rgba(56, 189, 248, 0.26), transparent 44%), radial-gradient(circle at 84% 22%, rgba(59, 130, 246, 0.2), transparent 40%), radial-gradient(circle at 46% 84%, rgba(20, 184, 166, 0.16), transparent 52%)",
      };
    }
    if (style === "sunset") {
      return {
        backgroundColor,
        backgroundImage:
          "radial-gradient(circle at 18% 15%, rgba(251, 146, 60, 0.28), transparent 44%), radial-gradient(circle at 84% 22%, rgba(244, 63, 94, 0.22), transparent 40%), radial-gradient(circle at 46% 84%, rgba(249, 115, 22, 0.16), transparent 52%)",
      };
    }
    if (style === "forest") {
      return {
        backgroundColor,
        backgroundImage:
          "radial-gradient(circle at 18% 15%, rgba(34, 197, 94, 0.24), transparent 44%), radial-gradient(circle at 84% 22%, rgba(16, 185, 129, 0.2), transparent 40%), radial-gradient(circle at 46% 84%, rgba(5, 150, 105, 0.16), transparent 52%)",
      };
    }

    return {
      backgroundColor,
      backgroundImage:
        "radial-gradient(circle at 15% 15%, hsl(var(--primary) / 0.14), transparent 45%), radial-gradient(circle at 85% 22%, hsl(var(--accent) / 0.1), transparent 42%), radial-gradient(circle at 52% 88%, hsl(var(--primary) / 0.08), transparent 48%)",
    };
  }, [settings?.backgroundStyle]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl h-[82vh] p-0 overflow-hidden rounded-2xl glass-panel border-border/50" style={dialogBackgroundStyle}>
        <DialogHeader className="px-6 py-4 border-b border-border/50 bg-secondary/30">
          <DialogTitle className="font-display text-xl">{t(language, "sizeTree.title")}</DialogTitle>
          <DialogDescription>
            {t(language, "sizeTree.description")}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-[280px_1fr] h-[calc(82vh-84px)]">
          <div className="border-r border-border/40 bg-background/60">
            <div className="h-10 px-3 flex items-center border-b border-border/40">
              <span className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">{t(language, "sizeTree.drives")}</span>
            </div>
            <ScrollArea className="h-[calc(100%-2.5rem)]">
              <div className="p-2 space-y-1.5">
                {drivesLoading ? (
                  <div className="text-xs text-muted-foreground px-2 py-1 flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {t(language, "sizeTree.loadingDrives")}
                  </div>
                ) : !drives || drives.length === 0 ? (
                  <div className="text-xs text-muted-foreground px-2 py-1">{t(language, "sizeTree.noDrives")}</div>
                ) : (
                  drives.map((drive) => {
                    const active = selectedDrive === drive.path;
                    const freeGB = (drive.available / 1_000_000_000).toFixed(1);
                    return (
                      <button
                        key={drive.path}
                        onClick={() => {
                          setSelectedDrive(drive.path);
                        }}
                        className={`w-full p-2 rounded-lg border text-left transition-colors ${
                          active
                            ? "border-primary/60 bg-primary/15"
                            : "border-border/40 hover:bg-secondary/40"
                        }`}
                        title={drive.path}
                      >
                        <div className="flex items-center gap-2">
                          <HardDrive className="w-3.5 h-3.5 text-muted-foreground" />
                          <span className="text-sm font-medium truncate">{drive.name}</span>
                          <span className="text-xs ml-auto text-muted-foreground">{drive.use}%</span>
                        </div>
                        <div className="text-xs text-muted-foreground mt-1 truncate">{drive.path}</div>
                        <div className="text-xs text-muted-foreground">{freeGB} GB {t(language, "sizeTree.freeSpace")}</div>
                      </button>
                    );
                  })
                )}
              </div>
            </ScrollArea>
          </div>

          <div className="h-full bg-background/40">
            {!selectedDrive ? (
              <div className="h-full flex items-center justify-center p-8 text-center">
                <div>
                  <p className="text-sm text-muted-foreground">{t(language, "sizeTree.selectDrivePrompt")}</p>
                </div>
              </div>
            ) : (
              <div className="h-full">
                <div className="h-10 border-b border-border/40 px-3 flex items-center justify-between gap-3 bg-background/40">
                  <span className="text-xs text-muted-foreground truncate">{selectedDrive}</span>
                  <div className="flex items-center gap-3 shrink-0">
                    <label className="inline-flex items-center gap-2 text-[11px] text-muted-foreground">
                      <Switch checked={showHiddenInTree} onCheckedChange={setShowHiddenInTree} />
                      <span>{t(language, "sizeTree.showHidden")}</span>
                    </label>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs"
                      onClick={() => {
                        void refreshTree();
                      }}
                    >
                      {t(language, "sizeTree.refresh")}
                    </Button>
                  </div>
                </div>
                <div className="px-3 py-1.5 border-b border-border/30 text-[11px] text-muted-foreground bg-background/20">
                  {t(language, "sizeTree.cumulativeHint")}
                </div>
                <div className="h-[calc(100%-4.5rem)]">
                  <FolderTreePanel
                    root={treeRoot}
                    isLoading={usageLoading}
                    currentPath={selectedDrive}
                    language={language}
                    onNavigate={() => {
                      // Row click no longer changes the analysis root.
                    }}
                    onAnalyzeFromHere={(path) => {
                      setSelectedDrive(path);
                    }}
                    onLoadChildren={loadChildren}
                    onDeleteNode={requestDeleteNode}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && !isDeleting && setPendingDelete(null)}>
          <AlertDialogContent className="rounded-2xl border-border/50 glass-panel">
            <AlertDialogHeader>
              <AlertDialogTitle className="font-display text-xl">
                {pendingDelete?.isImportant ? t(language, "sizeTree.alert.importantTitle") : t(language, "sizeTree.alert.moveToTrashTitle")}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {pendingDelete?.isImportant
                  ? `${t(language, "sizeTree.alert.importantDescPrefix")} ${pendingDelete.kind === "directory" ? t(language, "sizeTree.kind.directory") : t(language, "sizeTree.kind.file")}: ${pendingDelete.path}. ${t(language, "sizeTree.alert.importantDescSuffix")}`
                  : `${t(language, "sizeTree.alert.moveToTrashDescPrefix")} ${pendingDelete?.kind === "directory" ? t(language, "sizeTree.kind.directory") : t(language, "sizeTree.kind.file")} \"${pendingDelete?.name}\"?`}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isDeleting} className="rounded-xl">{t(language, "common.cancel")}</AlertDialogCancel>
              <AlertDialogAction
                disabled={isDeleting}
                className="rounded-xl"
                onClick={(e) => {
                  e.preventDefault();
                  void confirmDeleteNode();
                }}
              >
                {isDeleting ? t(language, "sizeTree.alert.deleting") : pendingDelete?.isImportant ? t(language, "sizeTree.alert.confirmImportant") : t(language, "sizeTree.alert.confirmMove")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}
