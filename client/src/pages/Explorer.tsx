import { useState, useEffect } from "react";
import { Sidebar } from "@/components/Sidebar";
import { TopBar } from "@/components/TopBar";
import { GridView, ListView } from "@/components/FileViews";
import { SettingsDialog, NewFolderDialog, FilePreviewDialog } from "@/components/Dialogs";
import { useFiles, useCreateDirectory, useDeleteFile } from "@/hooks/use-files";
import { useSettings } from "@/hooks/use-settings";
import { useAddFavorite } from "@/hooks/use-favorites";
import { FileItem } from "@shared/routes";
import { FolderPlus, HardDrive, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@/components/ui/context-menu";

export default function Explorer() {
  const { data: settings, isLoading: settingsLoading } = useSettings();
  
  const [history, setHistory] = useState<string[]>(["/home/user"]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const currentPath = history[historyIndex];

  const [viewType, setViewType] = useState<'grid' | 'list'>('grid');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState<string | null>(null);

  const { data: fileData, isLoading: filesLoading, refetch } = useFiles(currentPath);
  const createDir = useCreateDirectory();
  const deleteFile = useDeleteFile();
  const addFavorite = useAddFavorite();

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
    }
  }, [settings]);

  const navigateTo = (path: string) => {
    if (path === currentPath) return;
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push(path);
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
  };

  const navigateBack = () => {
    if (historyIndex > 0) setHistoryIndex(historyIndex - 1);
  };

  const navigateForward = () => {
    if (historyIndex < history.length - 1) setHistoryIndex(historyIndex + 1);
  };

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

  const handleItemClick = (item: FileItem) => {
    if (item.type === 'directory') {
      navigateTo(item.path);
    } else {
      setPreviewFile(item.path);
    }
  };

  const handleDelete = (item: FileItem) => {
    if (confirm(`Are you sure you want to delete ${item.name}?`)) {
      deleteFile.mutate({ path: item.path, parentPath: currentPath });
    }
  };

  const handleFavorite = (item: FileItem) => {
    addFavorite.mutate({ name: item.name, path: item.path, icon: 'folder' });
  };

  const handleCreateFolder = (name: string) => {
    createDir.mutate({ path: currentPath, name });
  };

  // Filter hidden files based on settings
  const displayFiles = fileData?.items.filter(item => 
    settings?.showHiddenFiles ? true : !item.name.startsWith('.')
  ) || [];

  if (settingsLoading) {
    return <div className="h-screen w-screen flex items-center justify-center bg-background"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-background text-foreground transition-colors duration-300">
      <Sidebar 
        currentPath={currentPath}
        onNavigate={navigateTo}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      
      <div className="flex-1 flex flex-col min-w-0 bg-background/50 relative">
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
          onRefresh={() => refetch()}
        />

        <ContextMenu>
          <ContextMenuTrigger asChild>
            <ScrollArea className="flex-1" type="scroll">
              {filesLoading ? (
                <div className="p-8 grid grid-cols-5 gap-4">
                  {Array(10).fill(0).map((_, i) => (
                    <div key={i} className="h-24 rounded-2xl bg-secondary/40 animate-pulse"></div>
                  ))}
                </div>
              ) : displayFiles.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-muted-foreground p-12 min-h-[400px]">
                  <HardDrive className="w-16 h-16 mb-4 opacity-20" />
                  <p className="text-xl font-display font-medium text-foreground">This folder is empty</p>
                  <p className="text-sm mt-2">Right-click to create a new folder or add files here.</p>
                  <Button onClick={() => setNewFolderOpen(true)} variant="outline" className="mt-6 rounded-xl gap-2">
                    <FolderPlus className="w-4 h-4" />
                    New Folder
                  </Button>
                </div>
              ) : (
                <div className="pb-12">
                  {viewType === 'grid' ? (
                    <GridView 
                      files={displayFiles} 
                      onItemClick={handleItemClick}
                      onDelete={handleDelete}
                      onFavorite={handleFavorite}
                    />
                  ) : (
                    <ListView 
                      files={displayFiles} 
                      onItemClick={handleItemClick}
                      onDelete={handleDelete}
                      onFavorite={handleFavorite}
                    />
                  )}
                </div>
              )}
            </ScrollArea>
          </ContextMenuTrigger>
          <ContextMenuContent className="w-48 rounded-xl glass-panel border-border/50 shadow-xl">
            <ContextMenuItem onClick={() => setNewFolderOpen(true)} className="gap-2 cursor-pointer">
              <FolderPlus className="w-4 h-4" />
              New Folder
            </ContextMenuItem>
            <ContextMenuItem onClick={() => refetch()} className="gap-2 cursor-pointer">
              <Loader2 className="w-4 h-4" />
              Refresh
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
      </div>

      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
      <NewFolderDialog open={newFolderOpen} onOpenChange={setNewFolderOpen} onCreate={handleCreateFolder} />
      <FilePreviewDialog filePath={previewFile} open={!!previewFile} onOpenChange={(o) => !o && setPreviewFile(null)} />
    </div>
  );
}
