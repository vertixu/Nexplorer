import { 
  File, FileText, Image as ImageIcon, Code, 
  Folder, Archive, FileJson, Music, Video, 
  Terminal, Database, Monitor
} from "lucide-react";
import type { FileItem } from "@shared/routes";

interface FileIconProps {
  item: FileItem;
  className?: string;
}

export function FileIcon({ item, className = "w-6 h-6" }: FileIconProps) {
  if (item.type === "directory") {
    return <Folder className={`${className} text-primary fill-primary/20`} />;
  }

  if (item.type === "symlink") {
    return <Folder className={`${className} text-accent/70`} />;
  }

  const ext = item.extension?.toLowerCase();

  switch (ext) {
    case "txt":
    case "md":
    case "log":
      return <FileText className={`${className} text-muted-foreground`} />;
    case "jpg":
    case "jpeg":
    case "png":
    case "gif":
    case "svg":
    case "webp":
      return <ImageIcon className={`${className} text-emerald-500`} />;
    case "js":
    case "ts":
    case "jsx":
    case "tsx":
    case "html":
    case "css":
      return <Code className={`${className} text-yellow-500`} />;
    case "json":
      return <FileJson className={`${className} text-orange-500`} />;
    case "zip":
    case "tar":
    case "gz":
    case "rar":
      return <Archive className={`${className} text-rose-500`} />;
    case "mp3":
    case "wav":
    case "ogg":
      return <Music className={`${className} text-purple-500`} />;
    case "mp4":
    case "mov":
    case "avi":
    case "mkv":
      return <Video className={`${className} text-pink-500`} />;
    case "sh":
    case "bash":
    case "zsh":
      return <Terminal className={`${className} text-green-600`} />;
    case "db":
    case "sql":
    case "sqlite":
      return <Database className={`${className} text-blue-600`} />;
    case "exe":
    case "app":
    case "bin":
      return <Monitor className={`${className} text-slate-500`} />;
    default:
      return <File className={`${className} text-muted-foreground`} />;
  }
}
