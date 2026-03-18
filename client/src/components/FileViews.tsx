import { format } from "date-fns";
import { enUS, pl as plLocale } from "date-fns/locale";
import { FileIcon } from "./FileIcon";
import type { FileItem } from "@shared/routes";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger, ContextMenuSeparator } from "@/components/ui/context-menu";
import { Trash2, FolderOpen, Star, FileText, Copy, PenSquare, Files, CircleHelp, Archive, Package, Scissors, ClipboardPaste } from "lucide-react";
import { t } from "@/lib/i18n";

const ARCHIVE_EXTS = new Set([
  ".zip",
  ".tar",
  ".gz",
  ".tgz",
  ".bz2",
  ".tbz2",
  ".xz",
  ".txz",
  ".7z",
  ".rar",
  ".iso",
  ".cab",
  ".zst",
  ".arj",
  ".lzh",
  ".lha",
]);

function isArchiveItem(item: FileItem): boolean {
  if (item.type !== "file") return false;
  const name = item.name.toLowerCase();
  const ext = (item.extension ?? "").toLowerCase();
  return (
    ARCHIVE_EXTS.has(ext) ||
    name.endsWith(".tar.gz") ||
    name.endsWith(".tar.bz2") ||
    name.endsWith(".tar.xz")
  );
}

interface FileViewProps {
  files: FileItem[];
  language?: string;
  selectedPaths: Set<string>;
  onItemActivate: (item: FileItem) => void;
  onItemSelect: (item: FileItem, e: React.MouseEvent<HTMLButtonElement>) => void;
  onOpenParent: (item: FileItem) => void;
  onDelete: (item: FileItem) => void;
  onRename: (item: FileItem) => void;
  onDuplicate: (item: FileItem) => void;
  onCut: (item: FileItem) => void;
  onCopy: (item: FileItem) => void;
  onPasteInto: (item: FileItem) => void;
  onCopyName: (item: FileItem) => void;
  onOpenInNewTab: (item: FileItem) => void;
  hasClipboard: boolean;
  onCopyPath: (item: FileItem) => void;
  onShowProperties: (item: FileItem) => void;
  onFavoriteToggle: (item: FileItem) => void;
  isFavorited: (item: FileItem) => boolean;
  onExtractHere: (item: FileItem) => void;
  onExtractTo: (item: FileItem) => void;
  onPack: (item: FileItem) => void;
  sortBy: "name" | "date" | "type" | "size";
  sortOrder: "asc" | "desc";
  onSortChange: (key: "name" | "date" | "type" | "size") => void;
  gitStatuses: Record<string, string>;
  onDragStartItem: (item: FileItem) => void;
  onDropOnDirectory: (target: FileItem) => void;
  dragOverPath?: string | null;
  onDragEnterItem?: (item: FileItem) => void;
  onDragLeaveItem?: (item: FileItem) => void;
}

function formatSize(bytes: number) {
  if (bytes === 0) return "--";
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function gitBadge(status: string | undefined): { label: string; cls: string } | null {
  if (!status) return null;
  if (status.includes("U")) return { label: "U", cls: "bg-red-500/20 text-red-300 border-red-500/30" };
  if (status.includes("M")) return { label: "M", cls: "bg-amber-500/20 text-amber-300 border-amber-500/30" };
  if (status.includes("A")) return { label: "A", cls: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30" };
  if (status.includes("D")) return { label: "D", cls: "bg-rose-500/20 text-rose-300 border-rose-500/30" };
  if (status.includes("?")) return { label: "?", cls: "bg-sky-500/20 text-sky-300 border-sky-500/30" };
  return null;
}

function FileContextMenu({ item, children, language, onDelete, onFavoriteToggle, onItemActivate, onOpenParent, onRename, onDuplicate, onCut, onCopy, onPasteInto, onCopyName, onOpenInNewTab, hasClipboard, onCopyPath, onShowProperties, isFavorited, onExtractHere, onExtractTo, onPack }: FileViewProps & { item: FileItem, children: React.ReactNode }) {
  const favorited = isFavorited(item);
  const archive = isArchiveItem(item);
  const tr = (key: Parameters<typeof t>[1]) => t(language, key);

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent className="w-52 rounded-xl border-border/50 shadow-xl shadow-black/10 glass-panel">
        <ContextMenuItem onClick={() => onItemActivate(item)} className="gap-2 cursor-pointer">
          {item.type === 'directory' ? <FolderOpen className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
          {tr("fileMenu.open")}
        </ContextMenuItem>
        <ContextMenuItem onClick={() => onOpenParent(item)} className="gap-2 cursor-pointer">
          <FolderOpen className="w-4 h-4" />
          {tr("fileMenu.openParent")}
        </ContextMenuItem>
        <ContextMenuItem onClick={() => onOpenInNewTab(item)} className="gap-2 cursor-pointer">
          <FolderOpen className="w-4 h-4" />
          {tr("fileMenu.openInNewTab")}
        </ContextMenuItem>
        <ContextMenuSeparator className="bg-border/50" />
        <ContextMenuItem onClick={() => onRename(item)} className="gap-2 cursor-pointer">
          <PenSquare className="w-4 h-4" />
          {tr("fileMenu.rename")}
        </ContextMenuItem>
        <ContextMenuItem onClick={() => onDuplicate(item)} className="gap-2 cursor-pointer">
          <Files className="w-4 h-4" />
          {tr("fileMenu.duplicate")}
        </ContextMenuItem>
        <ContextMenuItem onClick={() => onCut(item)} className="gap-2 cursor-pointer">
          <Scissors className="w-4 h-4" />
          {tr("fileMenu.cut")}
        </ContextMenuItem>
        <ContextMenuItem onClick={() => onCopy(item)} className="gap-2 cursor-pointer">
          <Copy className="w-4 h-4" />
          {tr("fileMenu.copy")}
        </ContextMenuItem>
        {item.type === "directory" && (
          <ContextMenuItem onClick={() => onPasteInto(item)} disabled={!hasClipboard} className="gap-2 cursor-pointer">
            <ClipboardPaste className="w-4 h-4" />
            {tr("fileMenu.pasteInto")}
          </ContextMenuItem>
        )}
        <ContextMenuItem onClick={() => onCopyName(item)} className="gap-2 cursor-pointer">
          <FileText className="w-4 h-4" />
          {tr("fileMenu.copyName")}
        </ContextMenuItem>
        <ContextMenuItem onClick={() => onCopyPath(item)} className="gap-2 cursor-pointer">
          <Copy className="w-4 h-4" />
          {tr("fileMenu.copyPath")}
        </ContextMenuItem>
        <ContextMenuSeparator className="bg-border/50" />
        {/* Archive actions */}
        <ContextMenuItem onClick={() => onPack(item)} className="gap-2 cursor-pointer">
          <Package className="w-4 h-4" />
          {tr("fileMenu.packToArchive")}
        </ContextMenuItem>
        {archive && (
          <>
            <ContextMenuItem onClick={() => onExtractHere(item)} className="gap-2 cursor-pointer">
              <Archive className="w-4 h-4" />
              {tr("fileMenu.extractHere")}
            </ContextMenuItem>
            <ContextMenuItem onClick={() => onExtractTo(item)} className="gap-2 cursor-pointer">
              <Archive className="w-4 h-4" />
              {tr("fileMenu.extractTo")}
            </ContextMenuItem>
          </>
        )}
        <ContextMenuSeparator className="bg-border/50" />
        <ContextMenuItem onClick={() => onFavoriteToggle(item)} className="gap-2 cursor-pointer">
          <Star className="w-4 h-4" />
          {favorited ? tr("fileMenu.removeFromFavorites") : tr("fileMenu.addToFavorites")}
        </ContextMenuItem>
        <ContextMenuSeparator className="bg-border/50" />
        <ContextMenuItem
          onClick={() => onDelete(item)}
          className="gap-2 text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
          {tr("fileMenu.delete")}
        </ContextMenuItem>
        <ContextMenuSeparator className="bg-border/50" />
        <ContextMenuItem onClick={() => onShowProperties(item)} className="gap-2 cursor-pointer">
          <CircleHelp className="w-4 h-4" />
          {tr("fileMenu.properties")}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

export function GridView(props: FileViewProps) {
  const isPl = props.language === "pl";
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 p-4">
      {props.files.map((item) => (
        <FileContextMenu key={item.path} item={item} {...props}>
          <button
            onClick={(e) => props.onItemSelect(item, e)}
            onDoubleClick={() => props.onItemActivate(item)}
            draggable
            onDragStart={() => props.onDragStartItem(item)}
            onDragEnter={() => {
              if (item.type === "directory" && props.onDragEnterItem) {
                props.onDragEnterItem(item);
              }
            }}
            onDragOver={(e) => {
              if (item.type === "directory") e.preventDefault();
            }}
            onDragLeave={() => {
              if (item.type === "directory" && props.onDragLeaveItem) {
                props.onDragLeaveItem(item);
              }
            }}
            onDrop={(e) => {
              if (item.type === "directory") {
                e.preventDefault();
                props.onDropOnDirectory(item);
              }
            }}
            onContextMenu={(e) => {
              if (!props.selectedPaths.has(item.path)) {
                props.onItemSelect(item, e);
              }
            }}
            aria-selected={props.selectedPaths.has(item.path)}
            className={`group flex flex-col items-center gap-3 p-4 rounded-2xl text-center outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all ${
              props.dragOverPath === item.path && item.type === "directory"
                ? "glass-card ring-2 ring-emerald-500 bg-emerald-500/20"
                : props.selectedPaths.has(item.path)
                ? "glass-card ring-2 ring-primary/60 bg-primary/15"
                : "glass-card"
            }`}
          >
            <div className={`w-16 h-16 flex items-center justify-center rounded-2xl group-hover:scale-105 group-hover:shadow-md transition-all duration-300 ${props.selectedPaths.has(item.path) ? "bg-primary/20" : "bg-secondary/50"}`}>
              <FileIcon item={item} className="w-10 h-10" />
            </div>
            <div className="w-full">
              <div className="flex items-center justify-center gap-1.5">
                <p className="text-sm font-medium text-foreground text-truncate-1" title={item.name}>
                  {item.name}
                </p>
                {(() => {
                  const badge = gitBadge(props.gitStatuses[item.name]);
                  if (!badge) return null;
                  return (
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-md border ${badge.cls}`}>
                      {badge.label}
                    </span>
                  );
                })()}
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {item.type === 'directory'
                  ? `${formatSize(item.size)} ${isPl ? "uzyte" : "used"}`
                  : formatSize(item.size)}
              </p>
            </div>
          </button>
        </FileContextMenu>
      ))}
    </div>
  );
}

export function ListView(props: FileViewProps) {
  const isPl = props.language === "pl";
  const locale = isPl ? plLocale : enUS;
  return (
    <div className="min-w-full">
      <div className="grid grid-cols-12 gap-4 px-6 py-3 border-b border-border/50 text-xs font-semibold text-muted-foreground uppercase tracking-wider sticky top-0 bg-background/95 backdrop-blur z-10">
        <button onClick={() => props.onSortChange("name")} className="col-span-6 md:col-span-5 text-left hover:text-foreground transition-colors">
          Name {props.sortBy === "name" ? (props.sortOrder === "asc" ? "↑" : "↓") : ""}
        </button>
        <button onClick={() => props.onSortChange("date")} className="col-span-3 hidden md:block text-left hover:text-foreground transition-colors">
          Date Modified {props.sortBy === "date" ? (props.sortOrder === "asc" ? "↑" : "↓") : ""}
        </button>
        <button onClick={() => props.onSortChange("type")} className="col-span-2 hidden sm:block text-left hover:text-foreground transition-colors">
          Type {props.sortBy === "type" ? (props.sortOrder === "asc" ? "↑" : "↓") : ""}
        </button>
        <button onClick={() => props.onSortChange("size")} className="col-span-4 sm:col-span-2 text-right hover:text-foreground transition-colors">
          Size {props.sortBy === "size" ? (props.sortOrder === "asc" ? "↑" : "↓") : ""}
        </button>
      </div>
      
      <div className="flex flex-col p-2">
        {props.files.map((item) => (
          <FileContextMenu key={item.path} item={item} {...props}>
            <button
              onClick={(e) => props.onItemSelect(item, e)}
              onDoubleClick={() => props.onItemActivate(item)}
              draggable
              onDragStart={() => props.onDragStartItem(item)}
              onDragEnter={() => {
                if (item.type === "directory" && props.onDragEnterItem) {
                  props.onDragEnterItem(item);
                }
              }}
              onDragOver={(e) => {
                if (item.type === "directory") e.preventDefault();
              }}
              onDragLeave={() => {
                if (item.type === "directory" && props.onDragLeaveItem) {
                  props.onDragLeaveItem(item);
                }
              }}
              onDrop={(e) => {
                if (item.type === "directory") {
                  e.preventDefault();
                  props.onDropOnDirectory(item);
                }
              }}
              onContextMenu={(e) => {
                if (!props.selectedPaths.has(item.path)) {
                  props.onItemSelect(item, e);
                }
              }}
              aria-selected={props.selectedPaths.has(item.path)}
              className={`grid grid-cols-12 gap-4 px-4 py-2.5 rounded-xl transition-colors text-left items-center outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                props.dragOverPath === item.path && item.type === "directory"
                  ? "bg-emerald-500/20 ring-2 ring-emerald-500"
                  : props.selectedPaths.has(item.path)
                  ? "bg-primary/15 ring-1 ring-primary/50"
                  : "hover:bg-secondary/60"
              }`}
            >
              <div className="col-span-6 md:col-span-5 flex items-center gap-3 overflow-hidden">
                <FileIcon item={item} className="w-5 h-5 flex-shrink-0" />
                <span className="text-sm font-medium text-foreground text-truncate-1" title={item.name}>
                  {item.name}
                </span>
                {(() => {
                  const badge = gitBadge(props.gitStatuses[item.name]);
                  if (!badge) return null;
                  return (
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-md border ${badge.cls}`}>
                      {badge.label}
                    </span>
                  );
                })()}
              </div>
              <div className="col-span-3 hidden md:block text-sm text-muted-foreground">
                {format(new Date(item.lastModified), "PPpp", { locale })}
              </div>
              <div className="col-span-2 hidden sm:block text-sm text-muted-foreground capitalize">
                {item.type === 'directory' ? (isPl ? 'Folder' : 'File Folder') : item.extension || (isPl ? 'Plik' : 'File')}
              </div>
              <div className="col-span-4 sm:col-span-2 text-sm text-muted-foreground text-right">
                {formatSize(item.size)}
              </div>
            </button>
          </FileContextMenu>
        ))}
      </div>
    </div>
  );
}
