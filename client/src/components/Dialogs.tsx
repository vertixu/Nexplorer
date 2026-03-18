import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSettings, useUpdateSettings } from "@/hooks/use-settings";
import { useFileContent } from "@/hooks/use-files";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Loader2 } from "lucide-react";
import { t } from "@/lib/i18n";

type PreviewKind = "text" | "pdf" | "image" | "video" | "audio" | "unsupported";

function getPreviewKind(filePath: string | null): PreviewKind {
  if (!filePath) return "unsupported";

  const lower = filePath.toLowerCase();
  const ext = lower.includes(".") ? lower.slice(lower.lastIndexOf(".")) : "";

  if (ext === ".pdf") return "pdf";
  if ([".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg", ".avif"].includes(ext)) return "image";
  if ([".mp4", ".webm", ".mov", ".mkv", ".avi", ".m4v"].includes(ext)) return "video";
  if ([".mp3", ".wav", ".ogg", ".flac", ".m4a", ".aac"].includes(ext)) return "audio";
  if (
    [
      ".txt", ".md", ".json", ".js", ".ts", ".tsx", ".jsx", ".css", ".html", ".xml", ".yaml", ".yml", ".toml", ".ini", ".log", ".csv", ".sh", ".py", ".java", ".c", ".cpp", ".h", ".hpp", ".rs", ".go", ".php", ".sql"
    ].includes(ext)
  ) {
    return "text";
  }

  return "unsupported";
}

export function SettingsDialog({ open, onOpenChange }: { open: boolean, onOpenChange: (open: boolean) => void }) {
  const { data: settings, isLoading } = useSettings();
  const updateSettings = useUpdateSettings();

  if (isLoading || !settings) return null;

  const tr = (key: Parameters<typeof t>[1]) => t(settings.language, key);

  const handleSave = (updates: Partial<{
    theme: string;
    defaultView: string;
    showHiddenFiles: boolean;
    language: string;
    accentColor: string;
    backgroundStyle: string;
    globalShortcutEnabled: boolean;
  }>) => {
    // Handle global shortcut registration if changed
    if (updates.globalShortcutEnabled !== undefined) {
      const electronShortcut = (window as any).electronShortcut;
      if (electronShortcut) {
        electronShortcut.registerGlobalShortcut(updates.globalShortcutEnabled);
      }
    }

    updateSettings.mutate({
      theme: updates.theme ?? settings.theme,
      defaultView: updates.defaultView ?? settings.defaultView,
      showHiddenFiles: updates.showHiddenFiles ?? settings.showHiddenFiles,
      language: updates.language ?? settings.language,
      accentColor: updates.accentColor ?? settings.accentColor,
      backgroundStyle: updates.backgroundStyle ?? settings.backgroundStyle,
      globalShortcutEnabled: updates.globalShortcutEnabled ?? settings.globalShortcutEnabled,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px] rounded-2xl glass-panel border-border/50">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{tr("settings.preferences")}</DialogTitle>
          <DialogDescription>{tr("settings.description")}</DialogDescription>
        </DialogHeader>
        
        <div className="grid gap-6 py-4">
          <div className="space-y-2">
            <Label>{tr("settings.theme")}</Label>
            <Select 
              defaultValue={settings.theme} 
              onValueChange={(v) => handleSave({ theme: v })}
            >
              <SelectTrigger className="rounded-xl border-border/50 bg-secondary/50">
                <SelectValue placeholder="Select theme" />
              </SelectTrigger>
              <SelectContent className="rounded-xl glass-panel">
                <SelectItem value="light">{tr("settings.theme.light")}</SelectItem>
                <SelectItem value="dark">{tr("settings.theme.dark")}</SelectItem>
                <SelectItem value="system">{tr("settings.theme.system")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          
          <div className="space-y-2">
            <Label>{tr("settings.defaultView")}</Label>
            <Select 
              defaultValue={settings.defaultView}
              onValueChange={(v) => handleSave({ defaultView: v })}
            >
              <SelectTrigger className="rounded-xl border-border/50 bg-secondary/50">
                <SelectValue placeholder="Select view" />
              </SelectTrigger>
              <SelectContent className="rounded-xl glass-panel">
                <SelectItem value="grid">{tr("settings.view.grid")}</SelectItem>
                <SelectItem value="list">{tr("settings.view.list")}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between p-4 border border-border/50 rounded-xl bg-secondary/30">
            <div className="space-y-0.5">
              <Label className="text-base">{tr("settings.showHiddenFiles")}</Label>
              <p className="text-xs text-muted-foreground">{tr("settings.showHiddenFilesDesc")}</p>
            </div>
            <Switch 
              checked={settings.showHiddenFiles}
              onCheckedChange={(checked) => handleSave({ showHiddenFiles: checked })}
            />
          </div>

          <div className="flex items-center justify-between p-4 border border-border/50 rounded-xl bg-secondary/30">
            <div className="space-y-0.5">
              <Label className="text-base">{tr("settings.globalShortcut")}</Label>
              <p className="text-xs text-muted-foreground">{tr("settings.globalShortcutDesc")}</p>
              <p className="text-xs text-amber-600/80 mt-1">{tr("settings.globalShortcutWarning")}</p>
            </div>
            <Switch 
              checked={settings.globalShortcutEnabled ?? false}
              onCheckedChange={(checked) => handleSave({ globalShortcutEnabled: checked })}
            />
          </div>

          <div className="space-y-2">
            <Label>{tr("settings.language")}</Label>
            <Select
              defaultValue={settings.language || "en"}
              onValueChange={(v) => handleSave({ language: v })}
            >
              <SelectTrigger className="rounded-xl border-border/50 bg-secondary/50">
                <SelectValue placeholder="Select language" />
              </SelectTrigger>
              <SelectContent className="rounded-xl glass-panel">
                <SelectItem value="en">{tr("settings.language.en")}</SelectItem>
                <SelectItem value="pl">{tr("settings.language.pl")}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>{tr("settings.appearanceAccent")}</Label>
            <Select
              defaultValue={settings.accentColor || "blue"}
              onValueChange={(v) => handleSave({ accentColor: v })}
            >
              <SelectTrigger className="rounded-xl border-border/50 bg-secondary/50">
                <SelectValue placeholder="Select accent" />
              </SelectTrigger>
              <SelectContent className="rounded-xl glass-panel">
                <SelectItem value="blue">{tr("settings.accent.blue")}</SelectItem>
                <SelectItem value="emerald">{tr("settings.accent.emerald")}</SelectItem>
                <SelectItem value="amber">{tr("settings.accent.amber")}</SelectItem>
                <SelectItem value="rose">{tr("settings.accent.rose")}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>{tr("settings.backgroundStyle")}</Label>
            <Select
              defaultValue={settings.backgroundStyle || "default"}
              onValueChange={(v) => handleSave({ backgroundStyle: v })}
            >
              <SelectTrigger className="rounded-xl border-border/50 bg-secondary/50">
                <SelectValue placeholder="Select background" />
              </SelectTrigger>
              <SelectContent className="rounded-xl glass-panel">
                <SelectItem value="default">{tr("settings.bg.default")}</SelectItem>
                <SelectItem value="ocean">{tr("settings.bg.ocean")}</SelectItem>
                <SelectItem value="sunset">{tr("settings.bg.sunset")}</SelectItem>
                <SelectItem value="forest">{tr("settings.bg.forest")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="border-t border-border/40 mt-6 pt-4 px-6 pb-4">
          <p className="text-xs text-muted-foreground/60 text-center">
            {tr("common.madeWith")} ❤️ {tr("common.by")} vertixu
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function NewFolderDialog({ open, onOpenChange, onCreate }: { open: boolean, onOpenChange: (open: boolean) => void, onCreate: (name: string) => void }) {
  const { data: settings } = useSettings();
  const [name, setName] = useState("");
  const tr = (key: Parameters<typeof t>[1]) => t(settings?.language, key);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim()) {
      onCreate(name.trim());
      setName("");
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px] rounded-2xl glass-panel border-border/50">
        <DialogHeader>
          <DialogTitle className="font-display">{tr("dialogs.newFolder")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-4">
          <div className="space-y-2">
            <Label htmlFor="name">{tr("dialogs.folderName")}</Label>
            <Input 
              id="name" 
              value={name} 
              onChange={(e) => setName(e.target.value)} 
              placeholder="Untitled Folder"
              className="rounded-xl bg-secondary/50 border-border/50"
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} className="rounded-xl">{tr("common.cancel")}</Button>
            <Button type="submit" disabled={!name.trim()} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">{tr("common.create")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function FilePreviewDialog({ filePath, open, onOpenChange }: { filePath: string | null, open: boolean, onOpenChange: (open: boolean) => void }) {
  const previewKind = getPreviewKind(filePath);
  const rawUrl = filePath ? `/api/files/raw?path=${encodeURIComponent(filePath)}` : null;
  const { data, isLoading, error } = useFileContent(previewKind === "text" ? filePath : null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl h-[80vh] flex flex-col rounded-2xl glass-panel border-border/50 p-0 overflow-hidden">
        <DialogHeader className="px-6 py-4 border-b border-border/50 bg-secondary/30">
          <DialogTitle className="font-display flex items-center gap-2 text-truncate-1">
            {filePath?.split('/').pop() || 'Preview'}
          </DialogTitle>
        </DialogHeader>
        <div className="flex-1 overflow-hidden relative bg-background">
          {previewKind === "text" && isLoading ? (
            <div className="absolute inset-0 flex items-center justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : previewKind === "pdf" && rawUrl ? (
            <iframe
              src={rawUrl}
              className="h-full w-full border-0"
              title={filePath?.split('/').pop() || 'PDF Preview'}
            />
          ) : previewKind === "image" && rawUrl ? (
            <div className="h-full w-full overflow-auto p-4 flex items-center justify-center">
              <img
                src={rawUrl}
                alt={filePath?.split('/').pop() || 'Image Preview'}
                className="max-h-full max-w-full object-contain rounded-lg"
              />
            </div>
          ) : previewKind === "video" && rawUrl ? (
            <div className="h-full w-full p-4 flex items-center justify-center">
              <video src={rawUrl} controls className="max-h-full max-w-full rounded-lg bg-black" />
            </div>
          ) : previewKind === "audio" && rawUrl ? (
            <div className="h-full w-full p-6 flex items-center justify-center">
              <audio src={rawUrl} controls className="w-full max-w-xl" />
            </div>
          ) : previewKind === "text" && error ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground p-8 text-center">
              <p className="text-lg font-medium text-foreground">Cannot preview this file</p>
              <p className="mt-2 text-sm">The file might be too large or not readable as text.</p>
            </div>
          ) : previewKind === "text" ? (
            <ScrollArea className="h-full w-full">
              <pre className="p-6 text-sm font-mono text-foreground whitespace-pre-wrap break-words">
                {data?.content}
              </pre>
            </ScrollArea>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground p-8 text-center">
              <p className="text-lg font-medium text-foreground">Cannot preview this format</p>
              <p className="mt-2 text-sm">Use Open With to launch this file in another app.</p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
