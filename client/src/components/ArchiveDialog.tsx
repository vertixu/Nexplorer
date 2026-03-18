import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useFiles } from "@/hooks/use-files";
import { usePlaces } from "@/hooks/use-places";
import type { FileItem } from "@shared/routes";
import type { ArchiveState, ConflictDecision } from "@/hooks/use-archive";
import {
  Package,
  Archive,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Folder,
  Loader2,
  X,
  ArrowUp,
  Home,
  Dock,
  Download,
} from "lucide-react";

interface FolderPickerDialogProps {
  open: boolean;
  title: string;
  initialPath: string;
  onCancel: () => void;
  onConfirm: (path: string) => void;
}

function dirnamePath(filePath: string): string {
  const normalized = filePath.replace(/\/+$/, "");
  if (!normalized || normalized === "/") return "/";
  const idx = normalized.lastIndexOf("/");
  if (idx <= 0) return "/";
  return normalized.slice(0, idx);
}

function FolderPickerDialog({ open, title, initialPath, onCancel, onConfirm }: FolderPickerDialogProps) {
  const [currentPath, setCurrentPath] = useState(initialPath || "/");
  const { data: places } = usePlaces();
  const { data: fileData, isLoading } = useFiles(currentPath);

  useEffect(() => {
    if (open) {
      setCurrentPath(initialPath || "/");
    }
  }, [open, initialPath]);

  const folders = (fileData?.items ?? []).filter((item) => item.type === "directory");

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onCancel(); }}>
      <DialogContent className="sm:max-w-[760px] h-[72vh] rounded-2xl border-border/50 glass-panel p-0 overflow-hidden">
        <DialogHeader className="px-5 py-4 border-b border-border/50 bg-secondary/30">
          <DialogTitle className="font-display text-xl">{title}</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-[220px_1fr] h-[calc(72vh-124px)]">
          <div className="border-r border-border/40 bg-background/50 p-3 space-y-2">
            <button
              className="w-full text-left px-3 py-2 rounded-xl hover:bg-secondary/50 text-sm"
              onClick={() => setCurrentPath(places?.home || "/")}
            >
              <span className="inline-flex items-center gap-2"><Home className="w-4 h-4" /> Home</span>
            </button>
            <button
              className="w-full text-left px-3 py-2 rounded-xl hover:bg-secondary/50 text-sm"
              onClick={() => setCurrentPath(places?.desktop || "/")}
            >
              <span className="inline-flex items-center gap-2"><Dock className="w-4 h-4" /> Desktop</span>
            </button>
            <button
              className="w-full text-left px-3 py-2 rounded-xl hover:bg-secondary/50 text-sm"
              onClick={() => setCurrentPath(places?.downloads || "/")}
            >
              <span className="inline-flex items-center gap-2"><Download className="w-4 h-4" /> Downloads</span>
            </button>
          </div>

          <div className="flex flex-col min-h-0">
            <div className="px-4 py-2 border-b border-border/40 bg-background/40 flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-lg"
                onClick={() => setCurrentPath(dirnamePath(currentPath))}
              >
                <ArrowUp className="w-4 h-4" />
              </Button>
              <Input value={currentPath} onChange={(e) => setCurrentPath(e.target.value)} className="h-8 rounded-xl font-mono text-xs" />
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
                      onClick={() => setCurrentPath(folder.path)}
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

        <DialogFooter className="px-5 py-3 border-t border-border/40">
          <Button variant="ghost" className="rounded-xl" onClick={onCancel}>Cancel</Button>
          <Button className="rounded-xl" onClick={() => onConfirm(currentPath)}>Select This Folder</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Speed Sparkline (SVG) ───────────────────────────────────────────────────
function SpeedSparkline({ data }: { data: number[] }) {
  if (data.length < 2) {
    // Flat placeholder bars
    return (
      <div className="h-full flex items-end gap-px px-1">
        {Array(24)
          .fill(0)
          .map((_, i) => (
            <div
              key={i}
              className="flex-1 bg-primary/20 rounded-sm"
              style={{ height: `${20 + Math.sin(i * 0.7) * 10}%` }}
            />
          ))}
      </div>
    );
  }

  const max = Math.max(...data, 0.001);
  const W = 300;
  const H = 60;
  const pad = 2;

  const pts = data.map((v, i) => ({
    x: pad + (i / (data.length - 1)) * (W - pad * 2),
    y: H - pad - (v / max) * (H - pad * 2),
  }));

  const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
  const areaPath =
    linePath +
    ` L${pts[pts.length - 1].x},${H - pad} L${pts[0].x},${H - pad} Z`;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-full"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="archSpeedGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.35" />
          <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0.03" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill="url(#archSpeedGrad)" />
      <path
        d={linePath}
        fill="none"
        stroke="hsl(var(--primary))"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
function fmtDuration(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  return h > 0
    ? `${h}:${String(m % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`
    : `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function fmtFps(fps: number): string {
  if (fps <= 0) return "—";
  if (fps < 1) return `${(fps * 60).toFixed(0)} files/min`;
  return `${fps.toFixed(1)} files/s`;
}

function basename(p: string) {
  return p.replace(/\/$/, "").split("/").pop() ?? p;
}

function defaultArchiveName(items: FileItem[]): string {
  if (items.length === 1) return basename(items[0].path);
  return "archive";
}

// ─── Conflict Panel ───────────────────────────────────────────────────────────
interface ConflictPanelProps {
  conflicts: { archivePath: string; existingPath: string }[];
  onResolve: (d: ConflictDecision) => void;
}

function ConflictPanel({ conflicts, onResolve }: ConflictPanelProps) {
  const shown = conflicts.slice(0, 5);
  const extra = conflicts.length - shown.length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/30">
        <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
        <div className="flex flex-col gap-2 min-w-0">
          <p className="text-sm font-semibold text-foreground">
            {conflicts.length} file{conflicts.length !== 1 ? "s" : ""} already exist
            {conflicts.length === 1 ? "s" : ""} in the destination
          </p>
          <ul className="text-xs text-muted-foreground space-y-1 font-mono">
            {shown.map((c) => (
              <li key={c.archivePath} className="truncate">
                • {c.archivePath}
              </li>
            ))}
            {extra > 0 && (
              <li className="text-muted-foreground/60">…and {extra} more</li>
            )}
          </ul>
        </div>
      </div>

      <p className="text-sm text-muted-foreground text-center">
        How would you like to handle conflicts?
      </p>

      <div className="flex gap-2">
        <Button
          variant="destructive"
          className="flex-1 text-sm"
          onClick={() => onResolve("replace")}
        >
          Replace All
        </Button>
        <Button
          variant="outline"
          className="flex-1 text-sm"
          onClick={() => onResolve("skip")}
        >
          Skip Conflicts
        </Button>
        <Button
          variant="ghost"
          className="flex-1 text-sm text-muted-foreground"
          onClick={() => onResolve("cancel")}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}

// ─── Archive Progress Dialog ──────────────────────────────────────────────────
export interface ArchiveProgressDialogProps {
  open: boolean;
  state: ArchiveState;
  onClose: () => void;
  onCancel: () => void;
  onConflictResolve: (d: ConflictDecision) => void;
  onNavigateTo?: (path: string) => void;
}

export function ArchiveProgressDialog({
  open,
  state,
  onClose,
  onCancel,
  onConflictResolve,
  onNavigateTo,
}: ArchiveProgressDialogProps) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!open || !state.startedAt) return;
    if (["complete", "error", "cancelled"].includes(state.status)) {
      setElapsed(Date.now() - state.startedAt);
      return;
    }
    const id = setInterval(() => setElapsed(Date.now() - state.startedAt), 500);
    return () => clearInterval(id);
  }, [open, state.startedAt, state.status]);

  // Reset details panel when a new operation starts
  useEffect(() => {
    if (state.status === "starting") setDetailsOpen(false);
  }, [state.status]);

  const isTerminal = ["complete", "error", "cancelled"].includes(state.status);
  const isConflict = state.status === "awaiting-conflict";
  const isRunning = state.status === "running";
  const isStarting = state.status === "starting";

  const progress =
    state.totalFiles > 0
      ? Math.round((state.processedFiles / state.totalFiles) * 100)
      : 0;

  const currentSpeed =
    state.speedHistory.length > 0
      ? state.speedHistory[state.speedHistory.length - 1]
      : 0;

  const avgSpeed =
    state.speedHistory.length > 0
      ? state.speedHistory.reduce((a, b) => a + b, 0) / state.speedHistory.length
      : 0;

  const remaining =
    avgSpeed > 0 && state.totalFiles > state.processedFiles
      ? Math.round(((state.totalFiles - state.processedFiles) / avgSpeed) * 1000)
      : null;

  const handleDialogOpenChange = (v: boolean) => {
    if (!v) {
      if (isTerminal) onClose();
      else if (isConflict) {
        onConflictResolve("cancel");
        onClose();
      }
      // prevent close during active operation
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent className="sm:max-w-[480px] gap-0 p-0 overflow-hidden rounded-2xl border-border/50 shadow-2xl shadow-black/20">
        {/* Header */}
        <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-border/40">
          {/* Status icon */}
          {state.status === "complete" ? (
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
            </div>
          ) : state.status === "error" ? (
            <div className="w-10 h-10 rounded-xl bg-destructive/15 flex items-center justify-center shrink-0">
              <XCircle className="w-5 h-5 text-destructive" />
            </div>
          ) : state.status === "cancelled" ? (
            <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center shrink-0">
              <X className="w-5 h-5 text-muted-foreground" />
            </div>
          ) : isConflict ? (
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
            </div>
          ) : (
            <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
              {state.opType === "pack" ? (
                <Package className="w-5 h-5 text-primary" />
              ) : (
                <Archive className="w-5 h-5 text-primary" />
              )}
            </div>
          )}

          <div className="flex-1 min-w-0">
            <DialogTitle className="text-base font-semibold leading-snug">
              {state.status === "complete"
                ? state.opType === "pack"
                  ? "Archive Created"
                  : "Extraction Complete"
                : state.status === "error"
                  ? "Operation Failed"
                  : state.status === "cancelled"
                    ? "Operation Cancelled"
                    : isConflict
                      ? "File Conflicts Detected"
                      : state.opType === "pack"
                        ? "Creating Archive"
                        : "Extracting Archive"}
            </DialogTitle>
            <p className="text-xs text-muted-foreground truncate mt-0.5">{state.sourceName}</p>
          </div>

          {isTerminal && (
            <Button
              variant="ghost"
              size="icon"
              className="w-8 h-8 shrink-0 rounded-lg"
              onClick={onClose}
            >
              <X className="w-4 h-4" />
            </Button>
          )}
        </div>

        {/* Body */}
        <div className="px-6 py-5 flex flex-col gap-4">
          {/* STARTING */}
          {isStarting && (
            <div className="flex items-center justify-center gap-3 py-6 text-muted-foreground">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span className="text-sm">Preparing operation…</span>
            </div>
          )}

          {/* CONFLICT */}
          {isConflict && (
            <ConflictPanel conflicts={state.conflicts} onResolve={onConflictResolve} />
          )}

          {/* ERROR */}
          {state.status === "error" && (
            <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 flex flex-col gap-1.5">
              <p className="text-sm font-semibold text-destructive">Error Details</p>
              <p className="text-xs text-muted-foreground font-mono break-words leading-relaxed">
                {state.errorMessage}
              </p>
            </div>
          )}

          {/* CANCELLED */}
          {state.status === "cancelled" && (
            <div className="p-4 rounded-xl bg-muted/50 border border-border/30 text-center">
              <p className="text-sm text-muted-foreground">
                The operation was cancelled. Partially extracted files may remain in the
                destination.
              </p>
            </div>
          )}

          {/* COMPLETE */}
          {state.status === "complete" && (
            <div className="flex flex-col gap-3">
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-start gap-3">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {state.processedFiles} file
                    {state.processedFiles !== 1 ? "s" : ""} processed successfully
                  </p>
                  <p
                    className="text-xs text-muted-foreground mt-0.5 font-mono truncate"
                    title={state.outputPath ?? ""}
                  >
                    {state.outputPath}
                  </p>
                </div>
              </div>

              {state.outputPath && onNavigateTo && state.opType === "extract" && (
                <Button
                  variant="outline"
                  className="w-full gap-2 rounded-xl"
                  onClick={() => {
                    onNavigateTo(state.outputPath!);
                    onClose();
                  }}
                >
                  <Folder className="w-4 h-4" />
                  Open Destination Folder
                </Button>
              )}
            </div>
          )}

          {/* PROGRESS (running + terminal states with progress data) */}
          {(isRunning ||
            (isTerminal &&
              state.totalFiles > 0 &&
              state.status !== "cancelled")) && (
            <>
              {/* Destination */}
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Folder className="w-3.5 h-3.5 shrink-0 text-primary" />
                <span className="truncate font-mono">{state.destPath}</span>
              </div>

              {/* Progress bar */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">
                    {state.processedFiles} of {state.totalFiles} files
                  </span>
                  <span className="font-semibold tabular-nums">{progress}%</span>
                </div>
                <div className="relative h-2 w-full rounded-full overflow-hidden bg-secondary">
                  <div
                    className="absolute inset-y-0 left-0 rounded-full bg-primary transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>

              {/* Current file */}
              {state.currentFile && isRunning && (
                <div className="flex items-start gap-2 text-xs text-muted-foreground">
                  <span className="shrink-0 text-primary font-medium mt-0.5">↳</span>
                  <span
                    className="font-mono truncate"
                    title={state.currentFile}
                  >
                    {state.currentFile}
                  </span>
                </div>
              )}

              {/* Speed + time */}
              {isRunning && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
                  <span className="flex items-center gap-1">
                    <span className="text-primary">⚡</span>
                    {fmtFps(currentSpeed)}
                  </span>
                  <span className="text-border/60">·</span>
                  <span>⏱ {fmtDuration(elapsed)} elapsed</span>
                  {remaining != null && (
                    <>
                      <span className="text-border/60">·</span>
                      <span>~{fmtDuration(remaining)} remaining</span>
                    </>
                  )}
                </div>
              )}

              {/* More Details toggle */}
              {state.speedHistory.length > 1 && (
                <div className="border-t border-border/40 pt-3">
                  <button
                    onClick={() => setDetailsOpen((v) => !v)}
                    className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {detailsOpen ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                    <span>{detailsOpen ? "Hide Details" : "More Details"}</span>
                  </button>

                  {detailsOpen && (
                    <div className="mt-3 flex flex-col gap-3">
                      {/* Sparkline chart */}
                      <div className="rounded-xl bg-secondary/40 border border-border/40 p-3">
                        <p className="text-xs font-medium text-muted-foreground mb-2">
                          Transfer Rate (files/sec)
                        </p>
                        <div className="h-16 w-full">
                          <SpeedSparkline data={state.speedHistory} />
                        </div>
                      </div>

                      {/* Stats grid */}
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-xl bg-secondary/30 border border-border/30 p-3">
                          <p className="text-xs text-muted-foreground">Current</p>
                          <p className="text-sm font-semibold mt-0.5 tabular-nums">
                            {fmtFps(currentSpeed)}
                          </p>
                        </div>
                        <div className="rounded-xl bg-secondary/30 border border-border/30 p-3">
                          <p className="text-xs text-muted-foreground">Average</p>
                          <p className="text-sm font-semibold mt-0.5 tabular-nums">
                            {fmtFps(avgSpeed)}
                          </p>
                        </div>
                        <div className="rounded-xl bg-secondary/30 border border-border/30 p-3">
                          <p className="text-xs text-muted-foreground">Elapsed</p>
                          <p className="text-sm font-semibold mt-0.5 tabular-nums">
                            {fmtDuration(elapsed)}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer: cancel button during active ops */}
        {!isTerminal && !isConflict && !isStarting && (
          <div className="px-6 pb-5 flex justify-end border-t border-border/40 pt-4">
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 gap-2 rounded-xl"
              onClick={onCancel}
            >
              <X className="w-3.5 h-3.5" />
              Cancel Operation
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─── Extract Destination Dialog ───────────────────────────────────────────────
export interface ExtractDestDialogProps {
  open: boolean;
  sourcePath: string;
  defaultDest: string;
  onConfirm: (destPath: string) => void;
  onCancel: () => void;
}

export function ExtractDestDialog({
  open,
  sourcePath,
  defaultDest,
  onConfirm,
  onCancel,
}: ExtractDestDialogProps) {
  const [dest, setDest] = useState(defaultDest);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    if (open) setDest(defaultDest);
  }, [open, defaultDest]);

  const archName = basename(sourcePath);

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onCancel(); }}>
      <DialogContent className="sm:max-w-[420px] rounded-2xl border-border/50 shadow-2xl shadow-black/20">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
              <Archive className="w-4 h-4 text-primary" />
            </div>
            <DialogTitle>Extract Archive</DialogTitle>
          </div>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-2">
          <div className="text-sm text-muted-foreground">
            Extracting:{" "}
            <span className="font-medium text-foreground font-mono">{archName}</span>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ext-dest" className="text-sm font-medium">
              Destination folder
            </Label>
            <Input
              id="ext-dest"
              value={dest}
              onChange={(e) => setDest(e.target.value)}
              className="font-mono text-sm rounded-xl"
              placeholder="/path/to/destination"
              onKeyDown={(e) => {
                if (e.key === "Enter" && dest.trim()) onConfirm(dest.trim());
              }}
            />
            <p className="text-xs text-muted-foreground">
              The folder will be created if it doesn&apos;t exist.
            </p>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="ghost" className="rounded-xl" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="outline" className="rounded-xl" onClick={() => setPickerOpen(true)}>
            Browse...
          </Button>
          <Button
            onClick={() => { if (dest.trim()) onConfirm(dest.trim()); }}
            disabled={!dest.trim()}
            className="gap-2 rounded-xl"
          >
            <Archive className="w-4 h-4" />
            Extract
          </Button>
        </DialogFooter>
      </DialogContent>

      <FolderPickerDialog
        open={pickerOpen}
        title="Select Destination Folder"
        initialPath={dest || defaultDest}
        onCancel={() => setPickerOpen(false)}
        onConfirm={(path) => {
          setDest(path);
          setPickerOpen(false);
        }}
      />
    </Dialog>
  );
}

// ─── Pack Setup Dialog ────────────────────────────────────────────────────────
type ArchiveFormat = "zip" | "7z" | "tar.gz" | "tar.bz2" | "tar.xz";

const FORMAT_LABELS: Record<ArchiveFormat, string> = {
  zip: "ZIP (.zip)  —  universal, smaller",
  "7z": "7Z (.7z)  —  strongest compression",
  "tar.gz": "TAR.GZ (.tar.gz)  —  fast compression",
  "tar.bz2": "TAR.BZ2 (.tar.bz2)  —  better compression",
  "tar.xz": "TAR.XZ (.tar.xz)  —  best compression",
};

const FORMAT_EXT: Record<ArchiveFormat, string> = {
  zip: ".zip",
  "7z": ".7z",
  "tar.gz": ".tar.gz",
  "tar.bz2": ".tar.bz2",
  "tar.xz": ".tar.xz",
};

export interface PackSetupDialogProps {
  open: boolean;
  items: FileItem[];
  defaultDestDir: string;
  onConfirm: (outputPath: string, format: ArchiveFormat) => void;
  onCancel: () => void;
}

export function PackSetupDialog({
  open,
  items,
  defaultDestDir,
  onConfirm,
  onCancel,
}: PackSetupDialogProps) {
  const [archiveName, setArchiveName] = useState("");
  const [format, setFormat] = useState<ArchiveFormat>("zip");
  const [destDir, setDestDir] = useState(defaultDestDir);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    if (open) {
      setArchiveName(defaultArchiveName(items));
      setFormat("zip");
      setDestDir(defaultDestDir);
    }
  }, [open, items, defaultDestDir]);

  const trimmedName = archiveName.trim();
  const trimmedDest = destDir.trim().replace(/\/$/, "");
  const outputPath = trimmedDest && trimmedName ? `${trimmedDest}/${trimmedName}${FORMAT_EXT[format]}` : "";
  const isValid = Boolean(trimmedName && trimmedDest);

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onCancel(); }}>
      <DialogContent className="sm:max-w-[480px] rounded-2xl border-border/50 shadow-2xl shadow-black/20">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
              <Package className="w-4 h-4 text-primary" />
            </div>
            <DialogTitle>Create Archive</DialogTitle>
          </div>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-1">
          {/* Archive name */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="arc-name" className="text-sm font-medium">
              Archive name
            </Label>
            <Input
              id="arc-name"
              value={archiveName}
              onChange={(e) => setArchiveName(e.target.value)}
              className="font-mono text-sm rounded-xl"
              placeholder="my-archive"
            />
          </div>

          {/* Format */}
          <div className="flex flex-col gap-1.5">
            <Label className="text-sm font-medium">Format</Label>
            <Select value={format} onValueChange={(v) => setFormat(v as ArchiveFormat)}>
              <SelectTrigger className="text-sm rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                {(Object.keys(FORMAT_LABELS) as ArchiveFormat[]).map((f) => (
                  <SelectItem key={f} value={f} className="text-sm">
                    {FORMAT_LABELS[f]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Save to */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="arc-dest" className="text-sm font-medium">
              Save to folder
            </Label>
            <div className="flex gap-2">
              <Input
                id="arc-dest"
                value={destDir}
                onChange={(e) => setDestDir(e.target.value)}
                className="font-mono text-sm rounded-xl"
                placeholder="/path/to/folder"
              />
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => setPickerOpen(true)}>
                Browse...
              </Button>
            </div>
          </div>

          {/* Output preview */}
          {outputPath && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-secondary/40 border border-border/30">
              <Package className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <span
                className="text-xs font-mono text-muted-foreground truncate"
                title={outputPath}
              >
                {outputPath}
              </span>
            </div>
          )}

          {/* Contents list */}
          <div className="flex flex-col gap-1.5">
            <Label className="text-sm font-medium text-muted-foreground">
              Items to archive ({items.length})
            </Label>
            <ScrollArea className="h-28 rounded-xl border border-border/30 bg-secondary/20">
              <div className="p-2 flex flex-col gap-0.5">
                {items.map((item) => (
                  <div
                    key={item.path}
                    className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs"
                  >
                    {item.type === "directory" ? (
                      <Folder className="w-3.5 h-3.5 text-primary shrink-0" />
                    ) : (
                      <svg
                        className="w-3.5 h-3.5 text-muted-foreground shrink-0"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                        <polyline points="14 2 14 8 20 8" />
                      </svg>
                    )}
                    <span className="font-mono text-foreground/80 truncate">
                      {basename(item.path)}
                    </span>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        </div>

        <DialogFooter className="gap-2 pt-2">
          <Button variant="ghost" className="rounded-xl" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            disabled={!isValid}
            onClick={() => { if (isValid) onConfirm(outputPath, format); }}
            className="gap-2 rounded-xl"
          >
            <Package className="w-4 h-4" />
            Create Archive
          </Button>
        </DialogFooter>
      </DialogContent>

      <FolderPickerDialog
        open={pickerOpen}
        title="Select Save Location"
        initialPath={destDir || defaultDestDir}
        onCancel={() => setPickerOpen(false)}
        onConfirm={(path) => {
          setDestDir(path);
          setPickerOpen(false);
        }}
      />
    </Dialog>
  );
}
