import { useState, useEffect, useMemo, useRef, type CSSProperties } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Sidebar } from "@/components/Sidebar";
import { TopBar } from "@/components/TopBar";
import { GridView, ListView } from "@/components/FileViews";
import { SizeTreeDialog } from "@/components/SizeTreeDialog";
import { SettingsDialog, NewFolderDialog, FilePreviewDialog } from "@/components/Dialogs";
import {
  ArchiveProgressDialog,
  ExtractDestDialog,
  PackSetupDialog,
} from "@/components/ArchiveDialog";
import {
  useFiles,
  useCreateDirectory,
  useRenameFile,
  useDuplicateFile,
  useGitStatus,
  useUsageTree,
  moveItemsToTrash,
  undoLastTrash,
  deleteItemsPermanently,
  copyItems,
  moveItems,
  batchRenameItems,
  openArchiveInTemp,
  ArchivePasswordRequiredError,
} from "@/hooks/use-files";
import { useSettings } from "@/hooks/use-settings";
import { useAddFavorite, useFavorites, useRemoveFavorite } from "@/hooks/use-favorites";
import { useArchive } from "@/hooks/use-archive";
import { FileItem, api } from "@shared/routes";
import { FolderPlus, HardDrive, Loader2, Search, Plus, X, Columns2, GitFork, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@/components/ui/context-menu";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { ToastAction } from "@/components/ui/toast";
import { t } from "@/lib/i18n";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function dirname(filePath: string): string {
  const normalized = filePath.replace(/\/+$/, "");
  if (!normalized || normalized === "/") return "/";
  const idx = normalized.lastIndexOf("/");
  if (idx <= 0) return "/";
  return normalized.slice(0, idx);
}

type PendingDelete =
  | { mode: "single"; item: FileItem }
  | { mode: "multi"; items: FileItem[] }
  | null;

type SortKey = "name" | "date" | "type" | "size";

type FileClipboard = {
  paths: string[];
  cut: boolean;
} | null;

type PaneSide = "main" | "left" | "right";

type MovePair = {
  from: string;
  to: string;
};

type MoveHistoryEntry = {
  pairs: MovePair[];
  label: string;
};

type OpenWithApp = {
  id: string;
  name: string;
  icon?: string;
  exec?: string;
  isDefault?: boolean;
};

const USER_TRASH_SEGMENT = `${"/.local/share/Trash/files"}`;

function isPathInUserTrash(targetPath: string): boolean {
  return targetPath.includes(USER_TRASH_SEGMENT);
}

function DeleteSpeedSparkline({ data }: { data: number[] }) {
  if (data.length < 2) {
    return <div className="h-full w-full rounded-lg bg-secondary/30" />;
  }

  const width = 320;
  const height = 64;
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const range = Math.max(max - min, 1);

  const points = data
    .map((value, idx) => {
      const x = (idx / (data.length - 1)) * width;
      const y = height - ((value - min) / range) * (height - 6) - 3;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-full w-full" preserveAspectRatio="none">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2.5" className="text-primary" />
    </svg>
  );
}

function formatDeleteDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return m > 0 ? `${m}:${String(s).padStart(2, "0")}` : `${s}s`;
}

export default function Explorer() {
  const queryClient = useQueryClient();
  const { data: settings } = useSettings();
  const tr = (key: Parameters<typeof t>[1]) => t(settings?.language, key);
  const { toast } = useToast();
  
  const [history, setHistory] = useState<string[]>([""]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const currentPath = history[historyIndex];

  const [tabs, setTabs] = useState<string[]>([""]);
  const [activeTab, setActiveTab] = useState(0);
  const [splitView, setSplitView] = useState(false);
  const [splitRightPath, setSplitRightPath] = useState("");
  const [sizeTreeOpen, setSizeTreeOpen] = useState(false);

  const [viewType, setViewType] = useState<'grid' | 'list'>('grid');
  const [sortBy, setSortBy] = useState<SortKey>("name");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [selectionAnchor, setSelectionAnchor] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteProcessed, setDeleteProcessed] = useState(0);
  const [deleteTotal, setDeleteTotal] = useState(0);
  const [deleteCurrentItem, setDeleteCurrentItem] = useState("");
  const [deleteStartedAt, setDeleteStartedAt] = useState(0);
  const [deleteElapsedMs, setDeleteElapsedMs] = useState(0);
  const [deleteDetailsOpen, setDeleteDetailsOpen] = useState(false);
  const [deleteSpeedHistory, setDeleteSpeedHistory] = useState<number[]>([]);
  const [clipboard, setClipboard] = useState<FileClipboard>(null);
  const [dragPayload, setDragPayload] = useState<string[]>([]);
  const [dragOverPath, setDragOverPath] = useState<string | null>(null);
  const [dragOverPathLeft, setDragOverPathLeft] = useState<string | null>(null);
  const [dragOverPathRight, setDragOverPathRight] = useState<string | null>(null);
  const [batchRenameOpen, setBatchRenameOpen] = useState(false);
  const [batchPrefix, setBatchPrefix] = useState("renamed");
  const [opLog, setOpLog] = useState<string[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState<string | null>(null);

  // Archive state
  const archive = useArchive();
  const [packSetupOpen, setPackSetupOpen] = useState(false);
  const [packItems, setPackItems] = useState<FileItem[]>([]);
  const [extractDestOpen, setExtractDestOpen] = useState(false);
  const [extractDestSource, setExtractDestSource] = useState("");
  const [archivePasswordOpen, setArchivePasswordOpen] = useState(false);
  const [archivePassword, setArchivePassword] = useState("");
  const [archivePasswordTarget, setArchivePasswordTarget] = useState<string | null>(null);
  const [archivePasswordPane, setArchivePasswordPane] = useState<PaneSide>("main");
  const [archiveOpening, setArchiveOpening] = useState(false);
  const [archiveOpeningName, setArchiveOpeningName] = useState("");
  const [archiveOpeningStartedAt, setArchiveOpeningStartedAt] = useState(0);
  const [archiveOpeningElapsedMs, setArchiveOpeningElapsedMs] = useState(0);
  const [openWithOpen, setOpenWithOpen] = useState(false);
  const [openWithTarget, setOpenWithTarget] = useState<FileItem | null>(null);
  const [openWithApps, setOpenWithApps] = useState<OpenWithApp[]>([]);
  const [openWithLoading, setOpenWithLoading] = useState(false);
  const [openWithSelectedAppId, setOpenWithSelectedAppId] = useState<string>("");
  const [moveUndoStack, setMoveUndoStack] = useState<MoveHistoryEntry[]>([]);
  const [moveRedoStack, setMoveRedoStack] = useState<MoveHistoryEntry[]>([]);

  const deleteLastSampleTsRef = useRef(0);
  const deleteLastSampleProcessedRef = useRef(0);

  const { data: fileData, isLoading: filesLoading, refetch } = useFiles(currentPath);
  const { data: gitData, refetch: refetchGit } = useGitStatus(currentPath);
  const { data: usageData, refetch: refetchUsage } = useUsageTree(currentPath, 1);
  const { data: rightFileData, isLoading: rightFilesLoading, refetch: refetchRight } = useFiles(splitRightPath || currentPath);
  const { data: rightGitData, refetch: refetchRightGit } = useGitStatus(splitRightPath || currentPath);
  const { data: rightUsageData, refetch: refetchRightUsage } = useUsageTree(splitRightPath || currentPath, 1);
  const { data: favorites } = useFavorites();
  const createDir = useCreateDirectory();
  const renameFile = useRenameFile();
  const duplicateFile = useDuplicateFile();
  const addFavorite = useAddFavorite();
  const removeFavorite = useRemoveFavorite();

  // Apply settings on load
  useEffect(() => {
    if (settings) {
      setViewType(settings.defaultView as 'grid' | 'list');
      
      // Theme application logic
      const root = window.document.documentElement;
      if (settings.theme === 'dark' || 
         (settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }

      root.setAttribute('lang', settings.language || 'en');
      root.setAttribute('data-accent', settings.accentColor || 'blue');
      root.setAttribute('data-bg', settings.backgroundStyle || 'default');
    }
  }, [settings]);

  useEffect(() => {
    setSelectedPaths([]);
    setSelectionAnchor(null);
  }, [currentPath]);

  useEffect(() => {
    if (archive.state.status === "complete") {
      void refetch();
      void refetchGit();
      void refetchUsage();
      if (splitView) {
        void refetchRight();
        void refetchRightGit();
        void refetchRightUsage();
      }
      setOpLog((prev) => ["Archive operation finished", ...prev].slice(0, 8));
    }
  }, [archive.state.status, refetch, refetchGit, refetchUsage, refetchRight, refetchRightGit, refetchRightUsage, splitView]);

  useEffect(() => {
    const loadHome = async () => {
      try {
        const res = await fetch("/api/home", { credentials: "include" });
        if (!res.ok) return;
        const data = (await res.json()) as { path?: string };
        if (data.path && history[0] === "") {
          setHistory([data.path]);
          setHistoryIndex(0);
          setTabs([data.path]);
          setActiveTab(0);
          setSplitRightPath(dirname(data.path));
        }
      } catch {
        // Fallback remains handled by /api/files without path param.
      }
    };

    loadHome();
  }, []);

  useEffect(() => {
    if (!splitRightPath && currentPath) {
      setSplitRightPath(dirname(currentPath));
    }
  }, [currentPath, splitRightPath]);

  useEffect(() => {
    if (!isDeleting || !deleteStartedAt) return;
    const id = window.setInterval(() => {
      setDeleteElapsedMs(Date.now() - deleteStartedAt);
    }, 150);
    return () => window.clearInterval(id);
  }, [isDeleting, deleteStartedAt]);

  useEffect(() => {
    const refreshAll = () => {
      void refetch();
      void refetchGit();
      void refetchUsage();
      if (splitView) {
        void refetchRight();
        void refetchRightGit();
        void refetchRightUsage();
      }
    };

    const pollId = window.setInterval(refreshAll, 2500);
    const onFocus = () => refreshAll();
    const onVisibility = () => {
      if (document.visibilityState === "visible") refreshAll();
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(pollId);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refetch, refetchGit, refetchUsage, refetchRight, refetchRightGit, refetchRightUsage, splitView]);

  const navigateTo = (path: string) => {
    if (path === currentPath) return;
    setSearchQuery('');
    setSelectedPaths([]);
    setSelectionAnchor(null);
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push(path);
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
    setTabs((prev) => {
      const next = [...prev];
      next[activeTab] = path;
      return next;
    });
  };

  const navigateBack = () => {
    if (historyIndex > 0) setHistoryIndex(historyIndex - 1);
  };

  const navigateForward = () => {
    if (historyIndex < history.length - 1) setHistoryIndex(historyIndex + 1);
  };

  const openNewTab = (path = currentPath) => {
    setTabs((prev) => [...prev, path]);
    setActiveTab(tabs.length);
    navigateTo(path);
  };

  const closeTab = (index: number) => {
    if (tabs.length <= 1) return;
    const nextTabs = tabs.filter((_, i) => i !== index);
    const nextActive = index < activeTab ? activeTab - 1 : Math.min(activeTab, nextTabs.length - 1);
    setTabs(nextTabs);
    setActiveTab(nextActive);
    navigateTo(nextTabs[nextActive]);
  };

  const switchTab = (index: number) => {
    setActiveTab(index);
    navigateTo(tabs[index]);
  };

  const handleSortChange = (key: SortKey) => {
    if (sortBy === key) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortBy(key);
    setSortOrder("asc");
  };

  useEffect(() => {
    const onMouseButtonNavigate = (event: MouseEvent) => {
      // Mouse side buttons: 3 = Back, 4 = Forward
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.button === 3) {
        event.preventDefault();
        navigateBack();
      } else if (event.button === 4) {
        event.preventDefault();
        navigateForward();
      }
    };

    window.addEventListener("mouseup", onMouseButtonNavigate);
    return () => window.removeEventListener("mouseup", onMouseButtonNavigate);
  }, [historyIndex, history.length]);

  const navigateUp = () => {
    if (fileData?.parentPath) {
      navigateTo(fileData.parentPath);
    } else {
      // Fallback logic if parentPath isn't provided correctly
      const parts = currentPath.split('/').filter(Boolean);
      if (parts.length > 1) {
        parts.pop();
        navigateTo('/' + parts.join('/'));
      } else {
        navigateTo('/');
      }
    }
  };

  const navigateInPane = (pane: PaneSide, nextPath: string) => {
    if (splitView && pane === "right") {
      setSplitRightPath(nextPath);
      return;
    }
    navigateTo(nextPath);
  };

  const isArchiveFile = (item: FileItem): boolean => {
    const lowerName = item.name.toLowerCase();
    const ext = (item.extension ?? "").toLowerCase();
    return (
      ext === ".zip" ||
      ext === ".rar" ||
      ext === ".7z" ||
      ext === ".iso" ||
      ext === ".cab" ||
      ext === ".zst" ||
      ext === ".arj" ||
      ext === ".lzh" ||
      ext === ".lha" ||
      ext === ".tar" ||
      ext === ".tgz" ||
      ext === ".tbz2" ||
      ext === ".txz" ||
      lowerName.endsWith(".zip") ||
      lowerName.endsWith(".rar") ||
      lowerName.endsWith(".7z") ||
      lowerName.endsWith(".iso") ||
      lowerName.endsWith(".cab") ||
      lowerName.endsWith(".zst") ||
      lowerName.endsWith(".arj") ||
      lowerName.endsWith(".lzh") ||
      lowerName.endsWith(".lha") ||
      lowerName.endsWith(".tar.gz") ||
      lowerName.endsWith(".tar.bz2") ||
      lowerName.endsWith(".tar.xz")
    );
  };

  const shouldAskOpenWith = (item: FileItem): boolean => {
    if (item.type !== "file") return false;
    const ext = (item.extension ?? "").toLowerCase();
    const lowerName = item.name.toLowerCase();
    const openWithExts = new Set([
      ".exe",
      ".msi",
      ".bat",
      ".cmd",
      ".com",
      ".appimage",
      ".run",
      ".jar",
      ".bin",
      ".deb",
      ".rpm",
      ".apk",
      ".dmg",
      ".iso",
    ]);
    return openWithExts.has(ext) || lowerName.endsWith(".appimage");
  };

  const isRbxlFile = (item: FileItem): boolean => {
    if (item.type !== "file") return false;
    const ext = (item.extension ?? "").toLowerCase();
    const lowerName = item.name.toLowerCase();
    return ext === ".rbxl" || ext === ".rbxlx" || lowerName.endsWith(".rbxl") || lowerName.endsWith(".rbxlx");
  };

  const fetchOpenWithApps = async (filePath: string) => {
    setOpenWithLoading(true);
    try {
      const url = new URL("/api/apps/open-with", window.location.origin);
      url.searchParams.set("path", filePath);
      const res = await fetch(url.toString(), { credentials: "include" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({ message: "Failed to detect apps" }))) as { message?: string };
        throw new Error(data.message || "Failed to detect apps");
      }
      const data = (await res.json()) as { apps?: OpenWithApp[] };
      const apps = data.apps ?? [];
      setOpenWithApps(apps);
      const defaultApp = apps.find((app) => app.isDefault);
      setOpenWithSelectedAppId(defaultApp?.id ?? apps[0]?.id ?? "");
    } finally {
      setOpenWithLoading(false);
    }
  };

  const openWithDialogFor = async (item: FileItem) => {
    setOpenWithTarget(item);
    setOpenWithApps([]);
    setOpenWithSelectedAppId("");
    setOpenWithOpen(true);
    try {
      await fetchOpenWithApps(item.path);
    } catch (e) {
      toast({ title: "Cannot detect applications", description: (e as Error).message });
    }
  };

  const openFileWithApp = async (appId?: string) => {
    if (!openWithTarget) return;
    try {
      const res = await fetch("/api/apps/open-file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ path: openWithTarget.path, appId }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({ message: "Cannot open file" }))) as { message?: string };
        throw new Error(data.message || "Cannot open file");
      }
      setOpenWithOpen(false);
      setOpenWithTarget(null);
      setOpenWithApps([]);
      setOpenWithSelectedAppId("");
    } catch (e) {
      toast({ title: "Open failed", description: (e as Error).message });
    }
  };

  const openFilePathWithApp = async (filePath: string, appId?: string) => {
    const res = await fetch("/api/apps/open-file", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ path: filePath, appId }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({ message: "Cannot open file" }))) as { message?: string };
      throw new Error(data.message || "Cannot open file");
    }
  };

  const openArchive = async (archivePath: string, pane: PaneSide = "main", password?: string) => {
    setArchiveOpening(true);
    setArchiveOpeningName(archivePath.split("/").pop() ?? archivePath);
    setArchiveOpeningStartedAt(Date.now());
    setArchiveOpeningElapsedMs(0);
    try {
      const { mountPath } = await openArchiveInTemp(archivePath, password);
      setArchivePasswordOpen(false);
      setArchivePassword("");
      setArchivePasswordTarget(null);
      navigateInPane(pane, mountPath);
      setOpLog((prev) => [`Opened archive: ${archivePath.split("/").pop() ?? archivePath}`, ...prev].slice(0, 8));
    } catch (e) {
      if (e instanceof ArchivePasswordRequiredError) {
        setArchivePasswordTarget(archivePath);
        setArchivePasswordPane(pane);
        setArchivePassword("");
        setArchivePasswordOpen(true);
        return;
      }
      toast({ title: "Cannot open archive", description: (e as Error).message });
    } finally {
      setArchiveOpening(false);
      setArchiveOpeningName("");
      setArchiveOpeningStartedAt(0);
      setArchiveOpeningElapsedMs(0);
    }
  };

  useEffect(() => {
    if (!archiveOpening || !archiveOpeningStartedAt) return;
    const id = window.setInterval(() => {
      setArchiveOpeningElapsedMs(Date.now() - archiveOpeningStartedAt);
    }, 120);
    return () => window.clearInterval(id);
  }, [archiveOpening, archiveOpeningStartedAt]);

  const archiveOpeningSeconds = Math.max(0, Math.floor(archiveOpeningElapsedMs / 1000));
  const archiveOpeningProgress = Math.min(94, 12 + Math.round(Math.sqrt(archiveOpeningSeconds + 1) * 17));

  const handleItemActivate = (item: FileItem, pane: PaneSide = "main") => {
    if (item.type === "directory") {
      navigateInPane(pane, item.path);
      return;
    }

    if (isArchiveFile(item)) {
      void openArchive(item.path, pane);
      return;
    }

    if (isRbxlFile(item)) {
      void (async () => {
        try {
          await openFilePathWithApp(item.path, "__vinegar__");
        } catch {
          await openWithDialogFor(item);
        }
      })();
      return;
    }

    if (shouldAskOpenWith(item)) {
      void openWithDialogFor(item);
      return;
    }

    setPreviewFile(item.path);
  };

  const handleDelete = (item: FileItem) => {
    const contextItems = getContextItems(item);
    if (contextItems.length > 1) {
      setPendingDelete({ mode: "multi", items: contextItems });
      return;
    }
    setPendingDelete({ mode: "single", item });
  };

  const handleOpenParent = (item: FileItem, pane: PaneSide = "main") => {
    navigateInPane(pane, dirname(item.path));
  };

  const rememberMoveOperation = (sourcePaths: string[], destinationPaths: string[], label: string) => {
    const pairs = sourcePaths
      .map((from, idx) => ({ from, to: destinationPaths[idx] }))
      .filter((pair): pair is MovePair => Boolean(pair.to));
    if (pairs.length === 0) return;
    setMoveUndoStack((prev) => [...prev.slice(-19), { pairs, label }]);
    setMoveRedoStack([]);
  };

  const replayMove = async (pairs: MovePair[], invert: boolean): Promise<MovePair[]> => {
    const out: MovePair[] = [];
    for (const pair of pairs) {
      const source = invert ? pair.to : pair.from;
      const desired = invert ? pair.from : pair.to;
      const destinationDir = dirname(desired);
      const moved = await moveItems([source], destinationDir);
      const actual = moved.paths[0];
      if (actual) {
        out.push(invert ? { from: actual, to: pair.to } : { from: pair.from, to: actual });
      }
    }
    return out;
  };

  const handleUndoMove = async () => {
    const entry = moveUndoStack[moveUndoStack.length - 1];
    if (!entry) return;
    try {
      const redoPairs = await replayMove(entry.pairs, true);
      setMoveUndoStack((prev) => prev.slice(0, -1));
      if (redoPairs.length > 0) {
        setMoveRedoStack((prev) => [...prev.slice(-19), { pairs: redoPairs, label: entry.label }]);
      }
      await refetch();
      await refetchGit();
      await refetchRight();
      await refetchRightGit();
      toast({ title: "Undo move", description: entry.label });
    } catch (e) {
      toast({ title: "Undo failed", description: (e as Error).message });
    }
  };

  const handleRedoMove = async () => {
    const entry = moveRedoStack[moveRedoStack.length - 1];
    if (!entry) return;
    try {
      const undoPairs = await replayMove(entry.pairs, false);
      setMoveRedoStack((prev) => prev.slice(0, -1));
      if (undoPairs.length > 0) {
        setMoveUndoStack((prev) => [...prev.slice(-19), { pairs: undoPairs, label: entry.label }]);
      }
      await refetch();
      await refetchGit();
      await refetchRight();
      await refetchRightGit();
      toast({ title: "Redo move", description: entry.label });
    } catch (e) {
      toast({ title: "Redo failed", description: (e as Error).message });
    }
  };

  const handleRename = (item: FileItem) => {
    const nextName = prompt("New name:", item.name)?.trim();
    if (!nextName || nextName === item.name) return;
    renameFile.mutate({ path: item.path, newName: nextName });
  };

  const handleDuplicate = async (item: FileItem) => {
    const contextItems = getContextItems(item);
    if (contextItems.length <= 1) {
      duplicateFile.mutate({ path: item.path });
      return;
    }

    try {
      await Promise.all(contextItems.map((ctxItem) => duplicateFile.mutateAsync({ path: ctxItem.path })));
      toast({ title: "Duplicated", description: `${contextItems.length} item(s) duplicated` });
    } catch (e) {
      toast({ title: "Duplicate failed", description: (e as Error).message });
    }
  };

  const getContextTargets = (item: FileItem): string[] => {
    if (selectedSet.has(item.path) && selectedPaths.length > 1) {
      return selectedPaths;
    }
    return [item.path];
  };

  const getContextItems = (item: FileItem): FileItem[] => {
    const targets = getContextTargets(item);
    if (targets.length === 1) return [item];

    const byPath = new Map<string, FileItem>();
    for (const entry of displayFiles) byPath.set(entry.path, entry);
    for (const entry of displayFilesRight) if (!byPath.has(entry.path)) byPath.set(entry.path, entry);

    const items = targets
      .map((targetPath) => byPath.get(targetPath))
      .filter((entry): entry is FileItem => Boolean(entry));

    return items.length > 0 ? items : [item];
  };

  const handleCut = (item: FileItem) => {
    const targets = getContextTargets(item);
    setClipboard({ paths: targets, cut: true });
    toast({ title: "Cut", description: `${targets.length} item(s) ready to move` });
  };

  const handleCopy = (item: FileItem) => {
    const targets = getContextTargets(item);
    setClipboard({ paths: targets, cut: false });
    toast({ title: "Copied", description: `${targets.length} item(s) copied to clipboard` });
  };

  const handlePasteInto = async (item: FileItem) => {
    if (item.type !== "directory" || !clipboard || clipboard.paths.length === 0) return;
    try {
      if (clipboard.cut) {
        const moved = await moveItems(clipboard.paths, item.path);
        rememberMoveOperation(clipboard.paths, moved.paths, `to ${item.name}`);
        setOpLog((prev) => [`Moved ${moved.paths.length} item(s) to ${item.name}`, ...prev].slice(0, 8));
        setClipboard(null);
      } else {
        const copied = await copyItems(clipboard.paths, item.path);
        setOpLog((prev) => [`Copied ${copied.paths.length} item(s) to ${item.name}`, ...prev].slice(0, 8));
      }
      await refetch();
      await refetchGit();
      await refetchRight();
      await refetchRightGit();
    } catch (e) {
      toast({ title: "Paste failed", description: (e as Error).message });
    }
  };

  const handleCopyName = async (item: FileItem) => {
    const targets = getContextItems(item);
    const value = targets.map((entry) => entry.name).join("\n");
    try {
      await navigator.clipboard.writeText(value);
      toast({ title: "Name copied", description: `${targets.length} item(s)` });
    } catch {
      toast({ title: "Copy failed", description: value });
    }
  };

  const handleOpenInNewTab = (item: FileItem) => {
    const tabPath = item.type === "directory" ? item.path : dirname(item.path);
    openNewTab(tabPath);
  };

  const handleCopyPath = async (item: FileItem) => {
    const targets = getContextItems(item);
    const value = targets.map((entry) => entry.path).join("\n");
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      alert(`Path: ${value}`);
    }
  };

  const handleShowProperties = (item: FileItem) => {
    const message = [
      `Name: ${item.name}`,
      `Path: ${item.path}`,
      `Type: ${item.type}`,
      `Size: ${item.size} bytes`,
      `Last modified: ${item.lastModified}`,
    ].join("\n");
    alert(message);
  };

  // Archive handlers
  const handleExtractHere = (item: FileItem) => {
    // Extract to same directory as archive
    const destPath = dirname(item.path);
    void archive.startExtract(item.path, destPath);
  };

  const handleExtractTo = (item: FileItem) => {
    setExtractDestSource(item.path);
    setExtractDestOpen(true);
  };

  const selectedSet = useMemo(() => new Set(selectedPaths), [selectedPaths]);

  const handlePack = (item: FileItem) => {
    const selectedItems = displayFiles.filter((f) => selectedSet.has(f.path));
    if (selectedItems.length > 1 && selectedSet.has(item.path)) {
      setPackItems(selectedItems);
    } else {
      setPackItems([item]);
    }
    setPackSetupOpen(true);
  };

  const handlePackSelected = () => {
    const selectedItems = displayFiles.filter((f) => selectedSet.has(f.path));
    if (selectedItems.length === 0) return;
    setPackItems(selectedItems);
    setPackSetupOpen(true);
  };

  const handleFavoriteToggle = (item: FileItem) => {
    const existing = favorites?.find((fav) => fav.path === item.path);
    if (existing) {
      removeFavorite.mutate(existing.id);
      return;
    }

    addFavorite.mutate({
      name: item.name,
      path: item.path,
      icon: item.type === "directory" ? "folder" : "file",
    });
  };

  const isFavorited = (item: FileItem) => !!favorites?.some((fav) => fav.path === item.path);

  const handleCreateFolder = (name: string) => {
    createDir.mutate({ path: currentPath, name });
  };

  const buildUsageSizeMap = (root: { root?: { children: Array<{ path: string; size: number }> } } | undefined) => {
    const map = new Map<string, number>();
    const usageRoot = root?.root;
    if (!usageRoot) return map;
    for (const child of usageRoot.children) {
      map.set(child.path, child.size);
    }
    return map;
  };

  const leftUsageSizeByPath = useMemo(() => buildUsageSizeMap(usageData), [usageData]);
  const rightUsageSizeByPath = useMemo(() => buildUsageSizeMap(rightUsageData), [rightUsageData]);

  const buildDisplayFiles = (items: FileItem[] | undefined, usageSizeByPath: Map<string, number>) => {
    return (items
      ?.filter((item) => (settings?.showHiddenFiles ? true : !item.name.startsWith(".")))
      .map((item) => {
        if (item.type !== "directory") return item;
        const computedSize = usageSizeByPath.get(item.path);
        return computedSize == null ? item : { ...item, size: computedSize };
      }) ?? [])
      .filter((item) => {
        if (!searchQuery.trim()) return true;
        return item.name.toLowerCase().includes(searchQuery.trim().toLowerCase());
      })
      .sort((a, b) => {
        const factor = sortOrder === "asc" ? 1 : -1;
        if (a.type === "directory" && b.type !== "directory") return -1;
        if (a.type !== "directory" && b.type === "directory") return 1;

        if (sortBy === "name") return factor * a.name.localeCompare(b.name);
        if (sortBy === "date") return factor * (new Date(a.lastModified).getTime() - new Date(b.lastModified).getTime());
        if (sortBy === "size") return factor * (a.size - b.size);
        return factor * ((a.extension ?? a.type).localeCompare(b.extension ?? b.type));
      });
  };

  const displayFiles = useMemo(
    () => buildDisplayFiles(fileData?.items, leftUsageSizeByPath),
    [fileData?.items, leftUsageSizeByPath, searchQuery, settings?.showHiddenFiles, sortBy, sortOrder],
  );

  const displayFilesRight = useMemo(
    () => buildDisplayFiles(rightFileData?.items, rightUsageSizeByPath),
    [rightFileData?.items, rightUsageSizeByPath, searchQuery, settings?.showHiddenFiles, sortBy, sortOrder],
  );

  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTypingTarget =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        !!target?.isContentEditable;

      if (isTypingTarget) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
        e.preventDefault();
        setSelectedPaths(displayFiles.map((f) => f.path));
        setSelectionAnchor(displayFiles[0]?.path ?? null);
      }
    };

    window.addEventListener("keydown", onGlobalKeyDown);
    return () => window.removeEventListener("keydown", onGlobalKeyDown);
  }, [displayFiles]);

  const gitStatuses = gitData?.statuses ?? {};
  const gitStatusesRight = rightGitData?.statuses ?? {};

  const handleItemSelect = (item: FileItem, e: React.MouseEvent<HTMLButtonElement>) => {
    const targetPath = item.path;

    if (e.shiftKey && selectionAnchor) {
      const anchorIndex = displayFiles.findIndex((f) => f.path === selectionAnchor);
      const targetIndex = displayFiles.findIndex((f) => f.path === targetPath);
      if (anchorIndex >= 0 && targetIndex >= 0) {
        const [start, end] = anchorIndex < targetIndex
          ? [anchorIndex, targetIndex]
          : [targetIndex, anchorIndex];
        const rangePaths = displayFiles.slice(start, end + 1).map((f) => f.path);
        setSelectedPaths(rangePaths);
        return;
      }
    }

    if (e.metaKey || e.ctrlKey) {
      setSelectedPaths((prev) => {
        if (prev.includes(targetPath)) {
          const next = prev.filter((p) => p !== targetPath);
          if (selectionAnchor === targetPath) {
            setSelectionAnchor(next.length > 0 ? next[next.length - 1] : null);
          }
          return next;
        }
        return [...prev, targetPath];
      });
      setSelectionAnchor(targetPath);
      return;
    }

    setSelectedPaths([targetPath]);
    setSelectionAnchor(targetPath);
  };

  const clearSelection = () => {
    setSelectedPaths([]);
    setSelectionAnchor(null);
  };

  const handleDeleteSelected = async () => {
    const selectedItems = displayFiles.filter((f) => selectedSet.has(f.path));
    if (selectedItems.length === 0) return;
    setPendingDelete({ mode: "multi", items: selectedItems });
  };

  const getSelectedItems = () => displayFiles.filter((f) => selectedSet.has(f.path));

  const pasteClipboard = async () => {
    if (!clipboard || clipboard.paths.length === 0) return;
    try {
      if (clipboard.cut) {
        const moved = await moveItems(clipboard.paths, currentPath);
        rememberMoveOperation(clipboard.paths, moved.paths, `to ${currentPath}`);
        setOpLog((prev) => [`Moved ${moved.paths.length} item(s)`, ...prev].slice(0, 8));
        setClipboard(null);
      } else {
        const copied = await copyItems(clipboard.paths, currentPath);
        setOpLog((prev) => [`Copied ${copied.paths.length} item(s)`, ...prev].slice(0, 8));
      }
      await refetch();
      await refetchGit();
      await refetchRight();
      await refetchRightGit();
    } catch (e) {
      toast({ title: "Paste failed", description: (e as Error).message });
    }
  };

  const handleDropOnDirectory = async (target: FileItem) => {
    if (target.type !== "directory") return;
    const payload = dragPayload.length > 0 ? dragPayload : selectedPaths;
    if (payload.length === 0) return;
    if (payload.some((p) => dirname(p) === target.path)) return;
    try {
      const moved = await moveItems(payload, target.path);
      rememberMoveOperation(payload, moved.paths, `to ${target.name}`);
      setOpLog((prev) => [`Moved ${payload.length} item(s) to ${target.name}`, ...prev].slice(0, 8));
      await refetch();
      await refetchGit();
      await refetchRight();
      await refetchRightGit();
    } catch (e) {
      toast({ title: "Move failed", description: (e as Error).message });
    } finally {
      setDragPayload([]);
      setDragOverPath(null);
    }
  };

  const handleDragStartItem = (item: FileItem) => {
    if (selectedSet.has(item.path) && selectedPaths.length > 1) {
      setDragPayload(selectedPaths);
      return;
    }
    setDragPayload([item.path]);
  };

  const handleDragEnterItem = (item: FileItem, side: "main" | "left" | "right" = "main") => {
    if (item.type === "directory") {
      if (side === "left") {
        setDragOverPathLeft(item.path);
      } else if (side === "right") {
        setDragOverPathRight(item.path);
      } else {
        setDragOverPath(item.path);
      }
    }
  };

  const handleDragLeaveItem = (item: FileItem, side: "main" | "left" | "right" = "main") => {
    if (item.type === "directory") {
      if (side === "left" && dragOverPathLeft === item.path) {
        setDragOverPathLeft(null);
      } else if (side === "right" && dragOverPathRight === item.path) {
        setDragOverPathRight(null);
      } else if (side === "main" && dragOverPath === item.path) {
        setDragOverPath(null);
      }
    }
  };

  const handleBatchRename = async () => {
    const selectedItems = getSelectedItems();
    if (selectedItems.length < 2) return;
    try {
      const result = await batchRenameItems(selectedItems.map((f) => f.path), batchPrefix || "renamed", 1, 3);
      setBatchRenameOpen(false);
      setOpLog((prev) => [`Renamed ${result.renamed.length} item(s)`, ...prev].slice(0, 8));
      await refetch();
      await refetchGit();
    } catch (e) {
      toast({ title: "Batch rename failed", description: (e as Error).message });
    }
  };

  const explorerBackgroundStyle = useMemo<CSSProperties>(() => {
    const backgroundColor = "hsl(var(--background))";
    const style = settings?.backgroundStyle || "default";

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

  const confirmDelete = async () => {
    if (!pendingDelete) return;

    const deleteRequest = pendingDelete;
    setPendingDelete(null);

    setIsDeleting(true);
    setDeleteDetailsOpen(false);
    try {
      const paths = deleteRequest.mode === "single"
        ? [deleteRequest.item.path]
        : deleteRequest.items.map((item) => item.path);

      const startedAt = Date.now();
      setDeleteStartedAt(startedAt);
      setDeleteElapsedMs(0);
      setDeleteProcessed(0);
      setDeleteTotal(paths.length);
      setDeleteCurrentItem(paths[0] ?? "");
      setDeleteSpeedHistory([]);
      deleteLastSampleTsRef.current = startedAt;
      deleteLastSampleProcessedRef.current = 0;

      const onDeleteProgress = (processed: number, total: number, currentItem: string) => {
        setDeleteProcessed(processed);
        setDeleteTotal(total);
        setDeleteCurrentItem(currentItem);

        const now = Date.now();
        const elapsed = Math.max((now - deleteLastSampleTsRef.current) / 1000, 0.001);
        const deltaProcessed = processed - deleteLastSampleProcessedRef.current;
        const speed = deltaProcessed / elapsed;
        deleteLastSampleTsRef.current = now;
        deleteLastSampleProcessedRef.current = processed;

        setDeleteSpeedHistory((prev) => [...prev.slice(-29), speed]);
      };

      const shouldDeletePermanently = paths.every(isPathInUserTrash);

      if (shouldDeletePermanently) {
        const result = await deleteItemsPermanently(paths, onDeleteProgress);
        setOpLog((prev) => [`Permanently deleted ${result.count} item(s)`, ...prev].slice(0, 8));
        if (result.failedCount > 0) {
          const firstError = result.failed[0];
          toast({
            title: "Deleted partially",
            description: firstError
              ? `Deleted ${result.count}/${paths.length}. Failed: ${firstError.path} (${firstError.message || "unknown error"})`
              : `Deleted ${result.count}/${paths.length}. Some items could not be removed.`,
          });
        } else {
          toast({
            title: "Deleted permanently",
            description: `${result.count} item(s) removed forever.`,
          });
        }

        clearSelection();
        await refetch();
        await refetchGit();
        await queryClient.invalidateQueries({ queryKey: [api.drives.list.path] });
        return;
      }

      const result = await moveItemsToTrash(paths, onDeleteProgress);
      setOpLog((prev) => [`Moved ${result.count} item(s) to trash`, ...prev].slice(0, 8));
      toast({
        title: "Moved to Trash",
        description: `${result.count} item(s) moved.`,
        action: (
          <ToastAction
            altText="Undo delete"
            onClick={async () => {
              const restored = await undoLastTrash();
              setOpLog((prev) => [`Restored ${restored.restored} item(s) from trash`, ...prev].slice(0, 8));
              await refetch();
              await refetchGit();
              await queryClient.invalidateQueries({ queryKey: [api.drives.list.path] });
            }}
          >
            Undo
          </ToastAction>
        ),
      });

      if (deleteRequest.mode === "single") {
        setSelectedPaths((prev) => prev.filter((p) => p !== deleteRequest.item.path));
      } else {
        clearSelection();
      }
      await refetch();
      await refetchGit();
      await queryClient.invalidateQueries({ queryKey: [api.drives.list.path] });
    } catch (e) {
      toast({
        title: "Delete failed",
        description: (e as Error).message,
      });
      await refetch();
      await refetchGit();
      await queryClient.invalidateQueries({ queryKey: [api.drives.list.path] });
    } finally {
      setIsDeleting(false);
      setDeleteCurrentItem("");
    }
  };

  const handleKeyDown = async (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const isTypingTarget =
      target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.tagName === "SELECT" ||
      target.isContentEditable;

    if (isTypingTarget) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
      e.preventDefault();
      setSelectedPaths(displayFiles.map((f) => f.path));
      setSelectionAnchor(displayFiles[0]?.path ?? null);
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") {
      if (selectedPaths.length === 0) return;
      e.preventDefault();
      setClipboard({ paths: selectedPaths, cut: false });
      const value = displayFiles
        .filter((f) => selectedSet.has(f.path))
        .map((f) => f.path)
        .join("\n");
      try {
        await navigator.clipboard.writeText(value);
      } catch {
        // ignore clipboard errors
      }
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "x") {
      if (selectedPaths.length === 0) return;
      e.preventDefault();
      setClipboard({ paths: selectedPaths, cut: true });
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v") {
      e.preventDefault();
      await pasteClipboard();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
      e.preventDefault();
      await handleUndoMove();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
      e.preventDefault();
      await handleRedoMove();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "n") {
      e.preventDefault();
      setNewFolderOpen(true);
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "l") {
      e.preventDefault();
      const pathInput = document.querySelector<HTMLInputElement>('input[placeholder="Path..."]');
      pathInput?.focus();
      pathInput?.select();
      return;
    }

    if (e.altKey && e.key === "ArrowUp") {
      e.preventDefault();
      navigateUp();
      return;
    }

    if (e.key === "Escape") {
      if (selectedPaths.length > 0) {
        e.preventDefault();
        clearSelection();
      }
      return;
    }

    if (e.key === "Delete") {
      e.preventDefault();
      await handleDeleteSelected();
      return;
    }

    if (e.key === "F2" && selectedPaths.length === 1) {
      e.preventDefault();
      const item = displayFiles.find((f) => f.path === selectedPaths[0]);
      if (item) handleRename(item);
      return;
    }

    if (e.key === "Enter" && selectedPaths.length === 1) {
      e.preventDefault();
      const item = displayFiles.find((f) => f.path === selectedPaths[0]);
      if (item) handleItemActivate(item);
      return;
    }

    if (e.key === " " && selectedPaths.length === 1) {
      e.preventDefault();
      const item = displayFiles.find((f) => f.path === selectedPaths[0]);
      if (item && isArchiveFile(item)) {
        void openArchive(item.path, "main");
        return;
      }
      if (item && item.type === "file") {
        setPreviewFile(item.path);
      }
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "r" && selectedPaths.length > 1) {
      e.preventDefault();
      setBatchRenameOpen(true);
      return;
    }

    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (displayFiles.length === 0) return;
      e.preventDefault();
      const direction = e.key === "ArrowDown" ? 1 : -1;
      const currentIndex = selectionAnchor
        ? displayFiles.findIndex((f) => f.path === selectionAnchor)
        : -1;
      const nextIndex = currentIndex < 0
        ? (direction > 0 ? 0 : displayFiles.length - 1)
        : Math.max(0, Math.min(displayFiles.length - 1, currentIndex + direction));

      const nextPath = displayFiles[nextIndex]?.path;
      if (nextPath) {
        setSelectedPaths([nextPath]);
        setSelectionAnchor(nextPath);
      }
    }
  };

  const pendingDeletePaths = pendingDelete
    ? pendingDelete.mode === "single"
      ? [pendingDelete.item.path]
      : pendingDelete.items.map((item) => item.path)
    : [];
  const pendingDeleteIsPermanent = pendingDeletePaths.length > 0 && pendingDeletePaths.every(isPathInUserTrash);
  const deleteProgressPercent = deleteTotal > 0 ? Math.round((deleteProcessed / deleteTotal) * 100) : 0;
  const deleteCurrentSpeed = deleteSpeedHistory.length > 0 ? deleteSpeedHistory[deleteSpeedHistory.length - 1] : 0;
  const deleteAverageSpeed = deleteSpeedHistory.length > 0
    ? deleteSpeedHistory.reduce((a, b) => a + b, 0) / deleteSpeedHistory.length
    : 0;

  const renderFilePane = (side: "main" | "left" | "right" = "main") => {
    const dragOverPathForThisPane = side === "left" ? dragOverPathLeft : side === "right" ? dragOverPathRight : dragOverPath;
    const handleDragEnter = (item: FileItem) => handleDragEnterItem(item, side);
    const handleDragLeave = (item: FileItem) => handleDragLeaveItem(item, side);
    const paneFiles = side === "right" ? displayFilesRight : displayFiles;
    const paneGitStatuses = side === "right" ? gitStatusesRight : gitStatuses;
    if (viewType === "grid") {
      return (
        <GridView
          files={paneFiles}
          language={settings?.language}
          selectedPaths={selectedSet}
          onItemActivate={(item) => handleItemActivate(item, side)}
          onItemSelect={handleItemSelect}
          onOpenParent={(item) => handleOpenParent(item, side)}
          onDelete={handleDelete}
          onRename={handleRename}
          onDuplicate={handleDuplicate}
          onCut={handleCut}
          onCopy={handleCopy}
          onPasteInto={handlePasteInto}
          onCopyName={handleCopyName}
          onOpenInNewTab={handleOpenInNewTab}
          hasClipboard={!!clipboard && clipboard.paths.length > 0}
          onCopyPath={handleCopyPath}
          onShowProperties={handleShowProperties}
          onFavoriteToggle={handleFavoriteToggle}
          isFavorited={isFavorited}
          onExtractHere={handleExtractHere}
          onExtractTo={handleExtractTo}
          onPack={handlePack}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={handleSortChange}
          gitStatuses={paneGitStatuses}
          dragOverPath={dragOverPathForThisPane}
          onDragStartItem={handleDragStartItem}
          onDragEnterItem={handleDragEnter}
          onDragLeaveItem={handleDragLeave}
          onDropOnDirectory={handleDropOnDirectory}
        />
      );
    }

    return (
      <ListView
        files={paneFiles}
        language={settings?.language}
        selectedPaths={selectedSet}
        onItemActivate={(item) => handleItemActivate(item, side)}
        onItemSelect={handleItemSelect}
        onOpenParent={(item) => handleOpenParent(item, side)}
        onDelete={handleDelete}
        onRename={handleRename}
        onDuplicate={handleDuplicate}
        onCut={handleCut}
        onCopy={handleCopy}
        onPasteInto={handlePasteInto}
        onCopyName={handleCopyName}
        onOpenInNewTab={handleOpenInNewTab}
        hasClipboard={!!clipboard && clipboard.paths.length > 0}
        onCopyPath={handleCopyPath}
        onShowProperties={handleShowProperties}
        onFavoriteToggle={handleFavoriteToggle}
        isFavorited={isFavorited}
        onExtractHere={handleExtractHere}
        onExtractTo={handleExtractTo}
        onPack={handlePack}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSortChange={handleSortChange}
        gitStatuses={paneGitStatuses}
        dragOverPath={dragOverPathForThisPane}
        onDragStartItem={handleDragStartItem}
        onDragEnterItem={handleDragEnter}
        onDragLeaveItem={handleDragLeave}
        onDropOnDirectory={handleDropOnDirectory}
      />
    );
  };

  const isPaneLoading = splitView ? filesLoading || rightFilesLoading : filesLoading;

  return (
    <div className="h-screen w-screen flex overflow-hidden text-foreground transition-colors duration-300" style={explorerBackgroundStyle}>
      <Sidebar 
        currentPath={currentPath}
        onNavigate={navigateTo}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      
      <div className="flex-1 flex flex-col min-w-0 bg-background/50 relative outline-none" tabIndex={0} onKeyDown={handleKeyDown}>
        {/* Subtle background gradient to add depth */}
        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary/5 rounded-full blur-3xl -z-10 pointer-events-none translate-x-1/3 -translate-y-1/3"></div>
        <div className="absolute bottom-0 left-0 w-[600px] h-[600px] bg-accent/5 rounded-full blur-3xl -z-10 pointer-events-none -translate-x-1/4 translate-y-1/4"></div>

        <TopBar 
          currentPath={currentPath}
          canGoBack={historyIndex > 0}
          canGoForward={historyIndex < history.length - 1}
          viewType={viewType}
          onNavigateBack={navigateBack}
          onNavigateForward={navigateForward}
          onNavigateUp={navigateUp}
          onPathSubmit={navigateTo}
          onViewChange={setViewType}
          onRefresh={() => {
            void refetch();
            void refetchGit();
            void refetchUsage();
            if (splitView) {
              void refetchRight();
              void refetchRightGit();
              void refetchRightUsage();
            }
          }}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
        />

        <div className="h-11 border-b border-border/40 px-3 flex items-center gap-2 bg-background/60 backdrop-blur">
          <div className="flex items-center gap-1 overflow-x-auto flex-1">
            {tabs.map((tabPath, idx) => {
              const isActive = idx === activeTab;
              return (
                <button
                  key={`${tabPath}-${idx}`}
                  onClick={() => switchTab(idx)}
                  className={`group flex items-center gap-2 px-3 h-8 rounded-lg text-xs min-w-[130px] max-w-[220px] ${
                    isActive ? "bg-primary/20 text-foreground" : "bg-secondary/30 text-muted-foreground hover:text-foreground"
                  }`}
                  title={tabPath}
                >
                  <span className="truncate flex-1 text-left">{tabPath || tr("explorer.newTab")}</span>
                  {tabs.length > 1 && (
                    <span
                      onClick={(e) => {
                        e.stopPropagation();
                        closeTab(idx);
                      }}
                      className="opacity-60 group-hover:opacity-100"
                    >
                      <X className="w-3.5 h-3.5" />
                    </span>
                  )}
                </button>
              );
            })}
            <Button variant="ghost" size="icon" onClick={() => openNewTab()} className="h-8 w-8 rounded-lg">
              <Plus className="w-4 h-4" />
            </Button>
          </div>
          <Button
            variant={splitView ? "secondary" : "ghost"}
            size="sm"
            onClick={() => {
              setSplitView((v) => {
                if (!v) {
                  setSplitRightPath((prev) => prev || dirname(currentPath));
                }
                return !v;
              });
            }}
            className="h-8 gap-1.5 rounded-lg"
          >
            <Columns2 className="w-4 h-4" />
            {tr("explorer.split")}
          </Button>
          <Button
            variant={sizeTreeOpen ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setSizeTreeOpen((v) => !v)}
            className="h-8 gap-1.5 rounded-lg"
          >
            <GitFork className="w-4 h-4" />
            {tr("explorer.sizeTree")}
          </Button>
        </div>

        <div className="flex-1 overflow-hidden flex">
          <ContextMenu>
            <ContextMenuTrigger asChild>
              <div className="flex-1 overflow-hidden">
              {isPaneLoading ? (
                <ScrollArea className="w-full h-full" type="scroll">
                  <div className="p-8 grid grid-cols-5 gap-4">
                    {Array(10).fill(0).map((_, i) => (
                      <div key={i} className="h-24 rounded-2xl bg-secondary/40 animate-pulse"></div>
                    ))}
                  </div>
                </ScrollArea>
              ) : displayFiles.length === 0 ? (
                <ScrollArea className="w-full h-full" type="scroll">
                  <div className="h-full flex flex-col items-center justify-center text-muted-foreground p-12 min-h-[400px]">
                    {searchQuery.trim() ? (
                      <>
                        <Search className="w-16 h-16 mb-4 opacity-20" />
                        <p className="text-xl font-display font-medium text-foreground">{tr("explorer.noResults")}</p>
                        <p className="text-sm mt-2">{tr("explorer.noResultsDesc")} <span className="font-mono text-foreground/70">"{searchQuery}"</span></p>
                        <Button onClick={() => setSearchQuery('')} variant="outline" className="mt-6 rounded-xl gap-2">
                          {tr("explorer.clearSearch")}
                        </Button>
                      </>
                    ) : (
                      <>
                        <HardDrive className="w-16 h-16 mb-4 opacity-20" />
                        <p className="text-xl font-display font-medium text-foreground">{tr("explorer.emptyFolder")}</p>
                        <p className="text-sm mt-2">{tr("explorer.emptyFolderDesc")}</p>
                        <Button onClick={() => setNewFolderOpen(true)} variant="outline" className="mt-6 rounded-xl gap-2">
                          <FolderPlus className="w-4 h-4" />
                          {tr("explorer.newFolder")}
                        </Button>
                      </>
                    )}
                  </div>
                </ScrollArea>
              ) : splitView ? (
                <div className="grid grid-cols-2 gap-3 p-3 h-full">
                  <ScrollArea type="scroll" className="rounded-xl border border-border/40 overflow-hidden bg-background/40">
                    <div className="pb-12" onMouseDown={(e) => {
                      if (e.target === e.currentTarget) {
                        clearSelection();
                      }
                    }}>
                      {renderFilePane("left")}
                    </div>
                  </ScrollArea>
                  <ScrollArea type="scroll" className="rounded-xl border border-border/40 overflow-hidden bg-background/40">
                    <div className="pb-12" onMouseDown={(e) => {
                      if (e.target === e.currentTarget) {
                        clearSelection();
                      }
                    }}>
                      {renderFilePane("right")}
                    </div>
                  </ScrollArea>
                </div>
              ) : (
                <ScrollArea className="w-full h-full" type="scroll">
                  <div className="pb-12" onMouseDown={(e) => {
                    if (e.target === e.currentTarget) {
                      clearSelection();
                    }
                  }}>
                    {renderFilePane("main")}
                  </div>
                </ScrollArea>
              )}
              </div>
            </ContextMenuTrigger>
            <ContextMenuContent className="w-48 rounded-xl glass-panel border-border/50 shadow-xl">
            {selectedPaths.length > 0 && (
              <ContextMenuItem onClick={handlePackSelected} className="gap-2 cursor-pointer">
                <FolderPlus className="w-4 h-4" />
                Pack selected ({selectedPaths.length})
              </ContextMenuItem>
            )}
            {selectedPaths.length > 1 && (
              <ContextMenuItem onClick={() => setBatchRenameOpen(true)} className="gap-2 cursor-pointer">
                <FolderPlus className="w-4 h-4" />
                Batch rename ({selectedPaths.length})
              </ContextMenuItem>
            )}
            <ContextMenuItem onClick={() => setNewFolderOpen(true)} className="gap-2 cursor-pointer">
              <FolderPlus className="w-4 h-4" />
              New Folder
            </ContextMenuItem>
            <ContextMenuItem onClick={() => {
              void refetch();
              void refetchUsage();
            }} className="gap-2 cursor-pointer">
              <Loader2 className="w-4 h-4" />
              Refresh
            </ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>
        </div>

        {opLog.length > 0 && (
          <div className="absolute right-4 bottom-4 w-[300px] rounded-xl border border-border/50 bg-background/90 backdrop-blur p-3 shadow-xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Background Operations</p>
            <div className="max-h-28 overflow-auto space-y-1.5 text-xs">
              {opLog.map((line, idx) => (
                <div key={`${line}-${idx}`} className="text-muted-foreground">• {line}</div>
              ))}
            </div>
          </div>
        )}
      </div>

      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
      <NewFolderDialog open={newFolderOpen} onOpenChange={setNewFolderOpen} onCreate={handleCreateFolder} />
      <FilePreviewDialog filePath={previewFile} open={!!previewFile} onOpenChange={(o) => !o && setPreviewFile(null)} />
      <SizeTreeDialog open={sizeTreeOpen} onOpenChange={setSizeTreeOpen} language={settings?.language} />

      <Dialog
        open={openWithOpen}
        onOpenChange={(open) => {
          if (!openWithLoading && !open) {
            setOpenWithOpen(false);
            setOpenWithTarget(null);
            setOpenWithApps([]);
            setOpenWithSelectedAppId("");
          }
        }}
      >
        <DialogContent className="sm:max-w-[520px] rounded-2xl border-border/50 glass-panel" style={explorerBackgroundStyle}>
          <DialogHeader>
            <DialogTitle className="font-display text-xl">Open With</DialogTitle>
            <DialogDescription>
              Choose application for: <span className="font-mono text-foreground/80">{openWithTarget?.name}</span>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 max-h-[300px] overflow-auto pr-1">
            {openWithLoading ? (
              <div className="text-sm text-muted-foreground flex items-center gap-2 py-6 justify-center">
                <Loader2 className="w-4 h-4 animate-spin" />
                Detecting installed applications...
              </div>
            ) : openWithApps.length === 0 ? (
              <div className="text-sm text-muted-foreground py-4">
                No associated applications detected. You can still try default system open.
              </div>
            ) : (
              openWithApps.map((app) => (
                <button
                  key={app.id}
                  onClick={() => setOpenWithSelectedAppId(app.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors ${
                    openWithSelectedAppId === app.id
                      ? "border-primary/60 bg-primary/15"
                      : "border-border/50 hover:bg-secondary/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium truncate">{app.name}</span>
                    {app.isDefault && <span className="text-[11px] text-primary font-semibold">Default</span>}
                  </div>
                  {app.exec && <p className="text-[11px] text-muted-foreground font-mono truncate mt-0.5">{app.exec}</p>}
                </button>
              ))
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              className="rounded-xl"
              onClick={() => {
                setOpenWithOpen(false);
                setOpenWithTarget(null);
                setOpenWithApps([]);
                setOpenWithSelectedAppId("");
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="outline"
              className="rounded-xl"
              onClick={() => {
                if (openWithTarget) {
                  setOpenWithOpen(false);
                  setOpenWithTarget(null);
                  setOpenWithApps([]);
                  setOpenWithSelectedAppId("");
                  setPreviewFile(openWithTarget.path);
                }
              }}
            >
              Preview Instead
            </Button>
            <Button
              type="button"
              className="rounded-xl"
              onClick={() => void openFileWithApp(openWithSelectedAppId || undefined)}
              disabled={openWithLoading}
            >
              Open
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={archivePasswordOpen}
        onOpenChange={(open) => {
          if (archiveOpening) return;
          if (!open) {
            setArchivePasswordOpen(false);
            setArchivePassword("");
            setArchivePasswordTarget(null);
            setArchivePasswordPane("main");
          }
        }}
      >
        <AlertDialogContent className="rounded-2xl border-border/50 glass-panel" style={explorerBackgroundStyle}>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-xl">Archive Password Required</AlertDialogTitle>
            <AlertDialogDescription>
              This archive is encrypted. Enter the password to open and browse its contents.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 py-1">
            <Input
              type="password"
              placeholder="Password"
              value={archivePassword}
              onChange={(e) => setArchivePassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && archivePassword.trim() && archivePasswordTarget) {
                  e.preventDefault();
                  void openArchive(archivePasswordTarget, archivePasswordPane, archivePassword);
                }
              }}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={archiveOpening} className="rounded-xl">Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={archiveOpening || !archivePassword.trim() || !archivePasswordTarget}
              className="rounded-xl"
              onClick={(e) => {
                e.preventDefault();
                if (!archivePasswordTarget) return;
                void openArchive(archivePasswordTarget, archivePasswordPane, archivePassword);
              }}
            >
              {archiveOpening ? "Opening..." : "Open Archive"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {archiveOpening && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center pointer-events-none">
          <div className="absolute inset-0 bg-black/20 backdrop-blur-[1px]" />
          <div className="relative w-[min(420px,92vw)] rounded-2xl border border-border/50 glass-panel p-5 shadow-2xl shadow-black/30" style={explorerBackgroundStyle}>
            <div className="flex items-center gap-3">
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">Opening archive...</p>
                <p className="text-xs text-muted-foreground truncate" title={archiveOpeningName}>{archiveOpeningName}</p>
              </div>
              <span className="ml-auto text-xs text-muted-foreground tabular-nums">{archiveOpeningProgress}%</span>
            </div>
            <div className="mt-4 h-2 w-full rounded-full bg-secondary/70 overflow-hidden relative">
              <div className="absolute inset-y-0 left-0 rounded-full bg-primary/40" style={{ width: `${archiveOpeningProgress}%` }} />
              <div className="archive-loader-segment absolute inset-y-0 w-1/4 rounded-full bg-primary" />
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">
              {archiveOpeningSeconds < 3
                ? "Reading archive headers..."
                : archiveOpeningSeconds < 10
                  ? `Unpacking listing... ${archiveOpeningSeconds}s`
                  : `Large archive, still loading... ${archiveOpeningSeconds}s`}
            </p>
          </div>
        </div>
      )}

      {isDeleting && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center pointer-events-none">
          <div className="absolute inset-0 bg-black/25 backdrop-blur-[1px]" />
          <div className="relative w-[min(460px,94vw)] rounded-2xl border border-border/50 glass-panel p-5 shadow-2xl shadow-black/30 pointer-events-auto" style={explorerBackgroundStyle}>
            <div className="flex items-center gap-3">
              <Loader2 className="w-5 h-5 animate-spin text-destructive" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">Deleting files...</p>
                <p className="text-xs text-muted-foreground truncate" title={deleteCurrentItem || "Waiting..."}>
                  {deleteCurrentItem || "Preparing..."}
                </p>
              </div>
              <span className="ml-auto text-xs text-muted-foreground tabular-nums">{deleteProgressPercent}%</span>
            </div>

            <div className="mt-4 h-2 w-full rounded-full bg-secondary/70 overflow-hidden relative">
              <div className="absolute inset-y-0 left-0 rounded-full bg-destructive/60 transition-all duration-250" style={{ width: `${deleteProgressPercent}%` }} />
            </div>

            <div className="mt-2 text-xs text-muted-foreground flex items-center justify-between">
              <span>{deleteProcessed}/{deleteTotal} item(s)</span>
              <span>{formatDeleteDuration(deleteElapsedMs)} elapsed</span>
            </div>

            <div className="mt-3 border-t border-border/40 pt-3">
              <button
                onClick={() => setDeleteDetailsOpen((v) => !v)}
                className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                {deleteDetailsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                <span>{deleteDetailsOpen ? "Hide details" : "Show details"}</span>
              </button>

              {deleteDetailsOpen && (
                <div className="mt-3 space-y-3">
                  <div className="rounded-xl bg-secondary/40 border border-border/40 p-3">
                    <p className="text-xs font-medium text-muted-foreground mb-2">Delete rate (items/sec)</p>
                    <div className="h-16 w-full">
                      <DeleteSpeedSparkline data={deleteSpeedHistory} />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div className="rounded-xl bg-secondary/30 border border-border/30 p-3">
                      <p className="text-xs text-muted-foreground">Current</p>
                      <p className="text-sm font-semibold mt-0.5 tabular-nums">{deleteCurrentSpeed.toFixed(2)} /s</p>
                    </div>
                    <div className="rounded-xl bg-secondary/30 border border-border/30 p-3">
                      <p className="text-xs text-muted-foreground">Average</p>
                      <p className="text-sm font-semibold mt-0.5 tabular-nums">{deleteAverageSpeed.toFixed(2)} /s</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <AlertDialog open={batchRenameOpen} onOpenChange={setBatchRenameOpen}>
        <AlertDialogContent className="rounded-2xl border-border/50 glass-panel">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-xl">Batch rename</AlertDialogTitle>
            <AlertDialogDescription>
              Rename {selectedPaths.length} selected items using a numbered pattern.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 py-2">
            <Input
              value={batchPrefix}
              onChange={(e) => setBatchPrefix(e.target.value)}
              placeholder="Prefix, e.g. project"
            />
            <p className="text-xs text-muted-foreground">Result format: {batchPrefix || "renamed"}-001</p>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl"
              onClick={(e) => {
                e.preventDefault();
                void handleBatchRename();
              }}
            >
              Rename all
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Archive dialogs */}
      <ArchiveProgressDialog
        open={archive.state.status !== "idle"}
        state={archive.state}
        onClose={archive.reset}
        onCancel={archive.cancel}
        onConflictResolve={archive.resolveConflict}
        onNavigateTo={navigateTo}
      />

      <ExtractDestDialog
        open={extractDestOpen}
        sourcePath={extractDestSource}
        defaultDest={currentPath}
        onConfirm={(destPath) => {
          setExtractDestOpen(false);
          void archive.startExtract(extractDestSource, destPath);
        }}
        onCancel={() => setExtractDestOpen(false)}
      />

      <PackSetupDialog
        open={packSetupOpen}
        items={packItems}
        defaultDestDir={currentPath}
        onConfirm={(outputPath, fmt) => {
          setPackSetupOpen(false);
          void archive.startPack(
            packItems.map((i) => i.path),
            outputPath,
            fmt,
          );
        }}
        onCancel={() => setPackSetupOpen(false)}
      />

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => { if (!open && !isDeleting) setPendingDelete(null); }}>
        <AlertDialogContent className="rounded-2xl border-border/50 glass-panel">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-xl">
              {pendingDeleteIsPermanent ? "Permanent delete confirmation" : "Delete confirmation"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete?.mode === "single"
                ? (pendingDeleteIsPermanent
                  ? `Are you sure you want to permanently delete ${pendingDelete.item.name}?`
                  : `Are you sure you want to delete ${pendingDelete.item.name}?`)
                : (pendingDeleteIsPermanent
                  ? `Are you sure you want to permanently delete ${pendingDelete?.items.length ?? 0} selected items?`
                  : `Are you sure you want to delete ${pendingDelete?.items.length ?? 0} selected items?`)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl" disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                void confirmDelete();
              }}
              disabled={isDeleting}
            >
              {isDeleting
                ? "Deleting..."
                : pendingDeleteIsPermanent
                  ? "Delete permanently"
                  : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
