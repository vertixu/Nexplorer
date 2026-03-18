import { useDrives } from "@/hooks/use-drives";
import { HardDrive, AlertCircle } from "lucide-react";

function formatGB(bytes: number): string {
  return (bytes / 1_000_000_000).toFixed(1);
}

export function StorageWidget() {
  const { data: drives, isLoading } = useDrives();

  if (isLoading || !drives || drives.length === 0) {
    return null;
  }

  const totalSize = drives.reduce((acc, d) => acc + d.size, 0);
  const totalUsed = drives.reduce((acc, d) => acc + (d.size - d.available), 0);
  const totalAvailable = drives.reduce((acc, d) => acc + d.available, 0);
  const overallPercent = totalSize > 0 ? Math.round((totalUsed / totalSize) * 100) : 0;

  let statusColor = "text-emerald-500";
  let barColor = "bg-emerald-500";
  if (overallPercent > 75) {
    statusColor = "text-red-500";
    barColor = "bg-red-500";
  } else if (overallPercent > 50) {
    statusColor = "text-amber-500";
    barColor = "bg-amber-500";
  }

  return (
    <div className="px-4 py-3 bg-gradient-to-br from-secondary/50 to-secondary/25 border border-border/40 rounded-xl mx-4 mb-4">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <HardDrive className="w-4 h-4 text-primary" />
          <span className="text-xs font-semibold text-foreground">Total Storage</span>
        </div>
        <span className={`text-xs font-bold ${statusColor}`}>{overallPercent}%</span>
      </div>
      <div className="w-full h-2 bg-secondary rounded-full overflow-hidden mb-2">
        <div className={`h-full ${barColor} transition-all duration-300`} style={{ width: `${overallPercent}%` }} />
      </div>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{formatGB(totalUsed)} GB used</span>
        <span>{formatGB(totalAvailable)} GB free</span>
      </div>
      {overallPercent > 85 && (
        <div className="mt-2 flex items-center gap-2 p-2 bg-red-500/10 border border-red-500/30 rounded-lg">
          <AlertCircle className="w-3.5 h-3.5 text-red-500 flex-shrink-0" />
          <span className="text-xs text-red-600 dark:text-red-400">Storage running low</span>
        </div>
      )}
    </div>
  );
}
