import { format } from "date-fns";
import { FileIcon } from "./FileIcon";
import type { FileItem } from "@shared/routes";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger, ContextMenuSeparator } from "@/components/ui/context-menu";
import { Trash2, FolderOpen, Star, FileText } from "lucide-react";

interface FileViewProps {
  files: FileItem[];
  onItemClick: (item: FileItem) => void;
  onDelete: (item: FileItem) => void;
  onFavorite: (item: FileItem) => void;
}

function formatSize(bytes: number) {
  if (bytes === 0) return "--";
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function FileContextMenu({ item, children, onDelete, onFavorite, onItemClick }: FileViewProps & { item: FileItem, children: React.ReactNode }) {
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent className="w-48 rounded-xl border-border/50 shadow-xl shadow-black/10 glass-panel">
        <ContextMenuItem onClick={() => onItemClick(item)} className="gap-2 cursor-pointer">
          {item.type === 'directory' ? <FolderOpen className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
          Open
        </ContextMenuItem>
        {item.type === 'directory' && (
          <ContextMenuItem onClick={() => onFavorite(item)} className="gap-2 cursor-pointer">
            <Star className="w-4 h-4" />
            Add to Favorites
          </ContextMenuItem>
        )}
        <ContextMenuSeparator className="bg-border/50" />
        <ContextMenuItem 
          onClick={() => onDelete(item)} 
          className="gap-2 text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
          Delete
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

export function GridView(props: FileViewProps) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 p-4">
      {props.files.map((item) => (
        <FileContextMenu key={item.path} item={item} {...props}>
          <button
            onClick={() => props.onItemClick(item)}
            className="group flex flex-col items-center gap-3 p-4 rounded-2xl glass-card text-center outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <div className="w-16 h-16 flex items-center justify-center bg-secondary/50 rounded-2xl group-hover:scale-105 group-hover:shadow-md transition-all duration-300">
              <FileIcon item={item} className="w-10 h-10" />
            </div>
            <div className="w-full">
              <p className="text-sm font-medium text-foreground text-truncate-1" title={item.name}>
                {item.name}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {item.type === 'directory' ? 'Folder' : formatSize(item.size)}
              </p>
            </div>
          </button>
        </FileContextMenu>
      ))}
    </div>
  );
}

export function ListView(props: FileViewProps) {
  return (
    <div className="min-w-full">
      <div className="grid grid-cols-12 gap-4 px-6 py-3 border-b border-border/50 text-xs font-semibold text-muted-foreground uppercase tracking-wider sticky top-0 bg-background/95 backdrop-blur z-10">
        <div className="col-span-6 md:col-span-5">Name</div>
        <div className="col-span-3 hidden md:block">Date Modified</div>
        <div className="col-span-2 hidden sm:block">Type</div>
        <div className="col-span-4 sm:col-span-2 text-right">Size</div>
      </div>
      
      <div className="flex flex-col p-2">
        {props.files.map((item) => (
          <FileContextMenu key={item.path} item={item} {...props}>
            <button
              onClick={() => props.onItemClick(item)}
              className="grid grid-cols-12 gap-4 px-4 py-2.5 rounded-xl hover:bg-secondary/60 transition-colors text-left items-center outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <div className="col-span-6 md:col-span-5 flex items-center gap-3 overflow-hidden">
                <FileIcon item={item} className="w-5 h-5 flex-shrink-0" />
                <span className="text-sm font-medium text-foreground text-truncate-1" title={item.name}>
                  {item.name}
                </span>
              </div>
              <div className="col-span-3 hidden md:block text-sm text-muted-foreground">
                {format(new Date(item.lastModified), "MMM d, yyyy HH:mm")}
              </div>
              <div className="col-span-2 hidden sm:block text-sm text-muted-foreground capitalize">
                {item.type === 'directory' ? 'File Folder' : item.extension || 'File'}
              </div>
              <div className="col-span-4 sm:col-span-2 text-sm text-muted-foreground text-right">
                {item.type === 'directory' ? '--' : formatSize(item.size)}
              </div>
            </button>
          </FileContextMenu>
        ))}
      </div>
    </div>
  );
}
