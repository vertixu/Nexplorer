import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useFiles } from "@/hooks/use-files";
import { usePlaces } from "@/hooks/use-places";
import { useSettings } from "@/hooks/use-settings";
import { ArrowUp, Dock, Download, Folder, Home, Loader2 } from "lucide-react";

type SaveRequest = {
  id: string;
  url: string;
  filename: string;
  totalBytes: number;
  mimeType: string;
};

function dirnamePath(p: string): string {
  const normalized = p.replace(/\/+$/, "");
  if (!normalized || normalized === "/") return "/";
  const idx = normalized.lastIndexOf("/");
  if (idx <= 0) return "/";
  return normalized.slice(0, idx);
}

function joinPath(dir: string, fileName: string): string {
  if (!dir || dir === "/") return `/${fileName}`;
  return `${dir.replace(/\/+$/, "")}/${fileName}`;
}

export function DownloadSaveOverlay() {
  const { data: places } = usePlaces();
  const { data: settings } = useSettings();
  const [request, setRequest] = useState<SaveRequest | null>(null);
  const [currentDir, setCurrentDir] = useState("/");
  const [fileName, setFileName] = useState("");
  const { data: fileData, isLoading } = useFiles(currentDir || "/");

  useEffect(() => {
    if (!window.electronDownloads) return;
    const unsubscribe = window.electronDownloads.onSaveRequest((incoming) => {
      const startDir = places?.downloads || places?.home || "/";
      setRequest(incoming);
      setCurrentDir(startDir);
      setFileName(incoming.filename || "download");
    });
    return unsubscribe;
  }, [places?.downloads, places?.home]);

  const closeWith = (savePath: string | null) => {
    if (!request || !window.electronDownloads) return;
    window.electronDownloads.respondSavePath({ id: request.id, savePath });
    setRequest(null);
  };

  const folders = useMemo(
    () => (fileData?.items ?? []).filter((item) => item.type === "directory"),
    [fileData?.items],
  );

  const style = useMemo(() => {
    const bg = settings?.backgroundStyle || "default";
    const backgroundColor = "hsl(var(--background))";
    if (bg === "ocean") {
      return {
        backgroundColor,
        backgroundImage:
          "radial-gradient(circle at 18% 15%, rgba(56, 189, 248, 0.26), transparent 44%), radial-gradient(circle at 84% 22%, rgba(59, 130, 246, 0.2), transparent 40%), radial-gradient(circle at 46% 84%, rgba(20, 184, 166, 0.16), transparent 52%)",
      };
    }
    if (bg === "sunset") {
      return {
        backgroundColor,
        backgroundImage:
          "radial-gradient(circle at 18% 15%, rgba(251, 146, 60, 0.28), transparent 44%), radial-gradient(circle at 84% 22%, rgba(244, 63, 94, 0.22), transparent 40%), radial-gradient(circle at 46% 84%, rgba(249, 115, 22, 0.16), transparent 52%)",
      };
    }
    if (bg === "forest") {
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
    <Dialog
      open={!!request}
      onOpenChange={(open) => {
        if (!open && request) {
          closeWith(null);
        }
      }}
    >
      <DialogContent className="sm:max-w-[860px] h-[78vh] rounded-2xl border-border/50 glass-panel p-0 overflow-hidden" style={style}>
        <DialogHeader className="px-5 py-4 border-b border-border/50 bg-secondary/30">
          <DialogTitle className="font-display text-xl">Save File As</DialogTitle>
          <p className="text-xs text-muted-foreground truncate">{request?.url}</p>
        </DialogHeader>

        <div className="grid grid-cols-[220px_1fr] h-[calc(78vh-136px)]">
          <div className="border-r border-border/40 bg-background/50 p-3 space-y-2">
            <button className="w-full text-left px-3 py-2 rounded-xl hover:bg-secondary/50 text-sm" onClick={() => setCurrentDir(places?.home || "/")}>
              <span className="inline-flex items-center gap-2"><Home className="w-4 h-4" /> Home</span>
            </button>
            <button className="w-full text-left px-3 py-2 rounded-xl hover:bg-secondary/50 text-sm" onClick={() => setCurrentDir(places?.desktop || "/")}>
              <span className="inline-flex items-center gap-2"><Dock className="w-4 h-4" /> Desktop</span>
            </button>
            <button className="w-full text-left px-3 py-2 rounded-xl hover:bg-secondary/50 text-sm" onClick={() => setCurrentDir(places?.downloads || "/")}>
              <span className="inline-flex items-center gap-2"><Download className="w-4 h-4" /> Downloads</span>
            </button>
          </div>

          <div className="flex flex-col min-h-0">
            <div className="px-4 py-2 border-b border-border/40 bg-background/40 flex items-center gap-2">
              <Button type="button" variant="ghost" size="icon" className="h-8 w-8 rounded-lg" onClick={() => setCurrentDir(dirnamePath(currentDir))}>
                <ArrowUp className="w-4 h-4" />
              </Button>
              <Input value={currentDir} onChange={(e) => setCurrentDir(e.target.value)} className="h-8 rounded-xl font-mono text-xs" />
            </div>

            <ScrollArea className="flex-1 min-h-0">
              <div className="p-3 space-y-1.5">
                {isLoading ? (
                  <div className="text-sm text-muted-foreground px-2 py-3 flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading folders...
                  </div>
                ) : folders.length === 0 ? (
                  <div className="text-sm text-muted-foreground px-2 py-3">No folders here</div>
                ) : (
                  folders.map((folder) => (
                    <button
                      key={folder.path}
                      onClick={() => setCurrentDir(folder.path)}
                      className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-secondary/40 text-sm flex items-center gap-2"
                    >
                      <Folder className="w-4 h-4 text-primary" />
                      <span className="truncate">{folder.name}</span>
                    </button>
                  ))
                )}
              </div>
            </ScrollArea>
          </div>
        </div>

        <DialogFooter className="px-5 py-3 border-t border-border/40 flex items-center gap-2">
          <Input
            value={fileName}
            onChange={(e) => setFileName(e.target.value)}
            className="rounded-xl font-mono text-sm"
            placeholder="File name"
          />
          <Button variant="ghost" className="rounded-xl" onClick={() => closeWith(null)}>Cancel</Button>
          <Button
            className="rounded-xl"
            onClick={() => closeWith(joinPath(currentDir, fileName || request?.filename || "download"))}
            disabled={!fileName.trim() && !request?.filename}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
