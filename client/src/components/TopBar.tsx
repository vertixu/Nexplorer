import { ArrowLeft, ArrowRight, ArrowUp, LayoutGrid, List as ListIcon, Search, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface TopBarProps {
  currentPath: string;
  canGoBack: boolean;
  canGoForward: boolean;
  viewType: 'grid' | 'list';
  onNavigateBack: () => void;
  onNavigateForward: () => void;
  onNavigateUp: () => void;
  onPathSubmit: (path: string) => void;
  onViewChange: (view: 'grid' | 'list') => void;
  onRefresh: () => void;
}

export function TopBar({
  currentPath,
  canGoBack,
  canGoForward,
  viewType,
  onNavigateBack,
  onNavigateForward,
  onNavigateUp,
  onPathSubmit,
  onViewChange,
  onRefresh
}: TopBarProps) {
  
  const handlePathKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      onPathSubmit(e.currentTarget.value);
    }
  };

  return (
    <div className="h-16 border-b border-border/50 glass-panel flex items-center px-4 gap-4 sticky top-0 z-10">
      <div className="flex items-center gap-1">
        <Button 
          variant="ghost" 
          size="icon" 
          disabled={!canGoBack}
          onClick={onNavigateBack}
          className="rounded-full w-9 h-9 hover:bg-secondary"
        >
          <ArrowLeft className="w-4 h-4" />
        </Button>
        <Button 
          variant="ghost" 
          size="icon" 
          disabled={!canGoForward}
          onClick={onNavigateForward}
          className="rounded-full w-9 h-9 hover:bg-secondary"
        >
          <ArrowRight className="w-4 h-4" />
        </Button>
        <Button 
          variant="ghost" 
          size="icon" 
          onClick={onNavigateUp}
          className="rounded-full w-9 h-9 hover:bg-secondary"
        >
          <ArrowUp className="w-4 h-4" />
        </Button>
        <Button 
          variant="ghost" 
          size="icon" 
          onClick={onRefresh}
          className="rounded-full w-9 h-9 hover:bg-secondary"
        >
          <RefreshCw className="w-4 h-4" />
        </Button>
      </div>

      <div className="flex-1 max-w-3xl flex items-center bg-secondary/50 border border-border/50 rounded-full px-4 py-1.5 focus-within:ring-2 focus-within:ring-primary/30 focus-within:border-primary/50 transition-all shadow-inner shadow-black/5">
        <Input 
          key={currentPath} // Force re-render on path change to update default value visually
          defaultValue={currentPath}
          onKeyDown={handlePathKeyDown}
          className="border-0 bg-transparent shadow-none focus-visible:ring-0 h-7 px-0 text-sm"
          placeholder="Path..."
        />
      </div>

      <div className="flex items-center bg-secondary/50 border border-border/50 rounded-full px-3 py-1.5 ml-auto hidden md:flex w-64 shadow-inner shadow-black/5 focus-within:ring-2 focus-within:ring-primary/30">
        <Search className="w-4 h-4 text-muted-foreground mr-2" />
        <Input 
          className="border-0 bg-transparent shadow-none focus-visible:ring-0 h-7 px-0 text-sm"
          placeholder="Search this folder..."
        />
      </div>

      <div className="flex items-center gap-1 bg-secondary/30 p-1 rounded-xl border border-border/40 ml-2">
        <Button 
          variant={viewType === 'grid' ? "secondary" : "ghost"} 
          size="icon" 
          onClick={() => onViewChange('grid')}
          className={`rounded-lg w-8 h-8 ${viewType === 'grid' ? 'shadow-sm bg-background text-primary' : 'text-muted-foreground'}`}
        >
          <LayoutGrid className="w-4 h-4" />
        </Button>
        <Button 
          variant={viewType === 'list' ? "secondary" : "ghost"} 
          size="icon" 
          onClick={() => onViewChange('list')}
          className={`rounded-lg w-8 h-8 ${viewType === 'list' ? 'shadow-sm bg-background text-primary' : 'text-muted-foreground'}`}
        >
          <ListIcon className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}
