import { Home, Download, FileText, Dock, Star, Settings, HardDrive, Trash2 } from "lucide-react";
import { useFavorites } from "@/hooks/use-favorites";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";

interface SidebarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onOpenSettings: () => void;
}

const QUICK_ACCESS = [
  { name: "Home", path: "/home", icon: Home },
  { name: "Dock", path: "/home/desktop", icon: Dock },
  { name: "Documents", path: "/home/documents", icon: FileText },
  { name: "Downloads", path: "/home/downloads", icon: Download },
];

export function Sidebar({ currentPath, onNavigate, onOpenSettings }: SidebarProps) {
  const { data: favorites, isLoading: isFavLoading } = useFavorites();

  return (
    <div className="w-64 flex flex-col glass-sidebar h-full text-sm">
      <div className="p-6">
        <h2 className="font-display text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-primary to-accent">
          Nexus Explorer
        </h2>
      </div>

      <ScrollArea className="flex-1 px-3">
        <div className="space-y-1 mb-6">
          <h3 className="px-3 text-xs font-semibold text-muted-foreground mb-2 tracking-wider uppercase">
            Quick Access
          </h3>
          {QUICK_ACCESS.map((item) => {
            const Icon = item.icon;
            const isActive = currentPath.startsWith(item.path);
            
            return (
              <button
                key={item.path}
                onClick={() => onNavigate(item.path)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl transition-all duration-200 ${
                  isActive 
                    ? "bg-primary/15 text-primary font-medium shadow-sm" 
                    : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? "text-primary" : "text-muted-foreground"}`} />
                {item.name}
              </button>
            );
          })}
        </div>

        <div className="space-y-1">
          <h3 className="px-3 text-xs font-semibold text-muted-foreground mb-2 tracking-wider uppercase flex items-center justify-between">
            Favorites
            <Star className="w-3 h-3" />
          </h3>
          
          {isFavLoading ? (
            Array(3).fill(0).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-3 py-2">
                <Skeleton className="w-4 h-4 rounded" />
                <Skeleton className="h-4 w-24 rounded" />
              </div>
            ))
          ) : favorites?.length === 0 ? (
            <p className="px-3 text-xs text-muted-foreground italic">No favorites yet</p>
          ) : (
            favorites?.map((fav) => {
              const isActive = currentPath === fav.path;
              return (
                <button
                  key={fav.id}
                  onClick={() => onNavigate(fav.path)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl transition-all duration-200 ${
                    isActive 
                      ? "bg-primary/15 text-primary font-medium" 
                      : "text-sidebar-foreground hover:bg-sidebar-accent"
                  }`}
                >
                  <Star className={`w-4 h-4 ${isActive ? "text-primary fill-primary" : "text-amber-400 fill-amber-400/20"}`} />
                  <span className="text-truncate-1">{fav.name}</span>
                </button>
              );
            })
          )}
        </div>
      </ScrollArea>

      <div className="p-4 mt-auto">
        <Separator className="mb-4 bg-border/50" />
        <Button 
          variant="ghost" 
          className="w-full justify-start gap-3 rounded-xl hover:bg-sidebar-accent"
          onClick={onOpenSettings}
        >
          <Settings className="w-4 h-4 text-muted-foreground" />
          Settings
        </Button>
      </div>
    </div>
  );
}
