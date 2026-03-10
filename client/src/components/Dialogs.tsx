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

export function SettingsDialog({ open, onOpenChange }: { open: boolean, onOpenChange: (open: boolean) => void }) {
  const { data: settings, isLoading } = useSettings();
  const updateSettings = useUpdateSettings();

  if (isLoading || !settings) return null;

  const handleSave = (theme: string, view: string, showHidden: boolean) => {
    updateSettings.mutate({ theme, defaultView: view, showHiddenFiles: showHidden });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px] rounded-2xl glass-panel border-border/50">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Preferences</DialogTitle>
          <DialogDescription>Customize your file explorer experience.</DialogDescription>
        </DialogHeader>
        
        <div className="grid gap-6 py-4">
          <div className="space-y-2">
            <Label>Theme</Label>
            <Select 
              defaultValue={settings.theme} 
              onValueChange={(v) => handleSave(v, settings.defaultView, settings.showHiddenFiles)}
            >
              <SelectTrigger className="rounded-xl border-border/50 bg-secondary/50">
                <SelectValue placeholder="Select theme" />
              </SelectTrigger>
              <SelectContent className="rounded-xl glass-panel">
                <SelectItem value="light">Light</SelectItem>
                <SelectItem value="dark">Dark</SelectItem>
                <SelectItem value="system">System</SelectItem>
              </SelectContent>
            </Select>
          </div>
          
          <div className="space-y-2">
            <Label>Default View</Label>
            <Select 
              defaultValue={settings.defaultView}
              onValueChange={(v) => handleSave(settings.theme, v, settings.showHiddenFiles)}
            >
              <SelectTrigger className="rounded-xl border-border/50 bg-secondary/50">
                <SelectValue placeholder="Select view" />
              </SelectTrigger>
              <SelectContent className="rounded-xl glass-panel">
                <SelectItem value="grid">Grid (Icons)</SelectItem>
                <SelectItem value="list">List (Details)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between p-4 border border-border/50 rounded-xl bg-secondary/30">
            <div className="space-y-0.5">
              <Label className="text-base">Show hidden files</Label>
              <p className="text-xs text-muted-foreground">Files starting with a dot (.)</p>
            </div>
            <Switch 
              checked={settings.showHiddenFiles}
              onCheckedChange={(checked) => handleSave(settings.theme, settings.defaultView, checked)}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function NewFolderDialog({ open, onOpenChange, onCreate }: { open: boolean, onOpenChange: (open: boolean) => void, onCreate: (name: string) => void }) {
  const [name, setName] = useState("");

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
          <DialogTitle className="font-display">New Folder</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-4">
          <div className="space-y-2">
            <Label htmlFor="name">Folder Name</Label>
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
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} className="rounded-xl">Cancel</Button>
            <Button type="submit" disabled={!name.trim()} className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">Create</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function FilePreviewDialog({ filePath, open, onOpenChange }: { filePath: string | null, open: boolean, onOpenChange: (open: boolean) => void }) {
  const { data, isLoading, error } = useFileContent(filePath);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl h-[80vh] flex flex-col rounded-2xl glass-panel border-border/50 p-0 overflow-hidden">
        <DialogHeader className="px-6 py-4 border-b border-border/50 bg-secondary/30">
          <DialogTitle className="font-display flex items-center gap-2 text-truncate-1">
            {filePath?.split('/').pop() || 'Preview'}
          </DialogTitle>
        </DialogHeader>
        <div className="flex-1 overflow-hidden relative bg-background">
          {isLoading ? (
            <div className="absolute inset-0 flex items-center justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : error ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground p-8 text-center">
              <p className="text-lg font-medium text-foreground">Cannot preview this file</p>
              <p className="mt-2 text-sm">The file might be a binary format or too large to read.</p>
            </div>
          ) : (
            <ScrollArea className="h-full w-full">
              <pre className="p-6 text-sm font-mono text-foreground whitespace-pre-wrap break-words">
                {data?.content}
              </pre>
            </ScrollArea>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
