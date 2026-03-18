import { useEffect, useMemo, useState } from "react";
import type { UsageTreeNode } from "@shared/routes";
import { ChevronRight, FileText, Folder, FolderOpen } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@/components/ui/context-menu";
import { t, type AppLanguage } from "@/lib/i18n";

interface FolderTreePanelProps {
  root: UsageTreeNode | null;
  isLoading: boolean;
  currentPath: string;
  language?: AppLanguage;
  onNavigate: (path: string) => void;
  onAnalyzeFromHere?: (path: string) => void;
  onLoadChildren?: (path: string) => Promise<void>;
  onDeleteNode?: (path: string, kind: "file" | "directory", name: string) => void;
}

function collectAncestorPaths(node: UsageTreeNode, targetPath: string, acc: string[] = []): string[] | null {
  if (targetPath === node.path || targetPath.startsWith(`${node.path}/`)) {
    const next = [...acc, node.path];
    for (const child of node.children) {
      const found = collectAncestorPaths(child, targetPath, next);
      if (found) return found;
    }
    return next;
  }
  return null;
}

function formatSize(bytes: number): string {
  if (bytes < 1_000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${(bytes / 1_000).toFixed(1)} KB`;
  if (bytes < 1_000_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
}

function TreeRow({
  node,
  level,
  currentPath,
  language,
  rootSize,
  expanded,
  loadingPaths,
  onToggle,
  onRefreshNode,
  onDeleteNode,
  onAnalyzeFromHere,
  onNavigate,
}: {
  node: UsageTreeNode;
  level: number;
  currentPath: string;
  language?: AppLanguage;
  rootSize: number;
  expanded: Set<string>;
  loadingPaths: Set<string>;
  onToggle: (path: string) => void;
  onRefreshNode: (path: string) => Promise<void>;
  onDeleteNode?: (path: string, kind: "file" | "directory", name: string) => void;
  onAnalyzeFromHere?: (path: string) => void;
  onNavigate: (path: string) => void;
}) {
  const isExpanded = expanded.has(node.path);
  const isActive = currentPath === node.path;
  const isDirectory = node.kind === "directory";
  const hasChildren = isDirectory;
  const relativeShare = rootSize > 0 ? Math.max(0, Math.min(100, (node.size / rootSize) * 100)) : 0;
  const isLoadingNode = loadingPaths.has(node.path);

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // no-op: clipboard may be unavailable in some environments
    }
  };

  return (
    <div>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <button
            onClick={() => {
              if (isDirectory) {
                onToggle(node.path);
              }
            }}
            className={`w-full flex items-center gap-1.5 px-2 py-1.5 rounded-md text-left text-xs transition-colors ${
              isActive ? "bg-primary/20 text-primary" : "hover:bg-secondary/50 text-foreground"
            }`}
            style={{ paddingLeft: `${level * 14 + 8}px` }}
            title={node.path}
          >
            <span
              onClick={(e) => {
                if (!hasChildren) return;
                e.preventDefault();
                e.stopPropagation();
                onToggle(node.path);
              }}
              className="inline-flex items-center justify-center w-4 h-4 rounded-sm hover:bg-background/60"
            >
              {hasChildren ? (
                <ChevronRight className={`w-3.5 h-3.5 text-muted-foreground transition-transform ${isExpanded ? "rotate-90" : ""}`} />
              ) : (
                <span className="w-3.5 h-3.5" />
              )}
            </span>
            {isDirectory ? (
              isExpanded ? (
                <FolderOpen className="w-3.5 h-3.5 text-primary" />
              ) : (
                <Folder className="w-3.5 h-3.5 text-muted-foreground" />
              )
            ) : (
              <FileText className="w-3.5 h-3.5 text-muted-foreground" />
            )}
            <span className="truncate flex-1">{node.name || node.path}</span>
            {isLoadingNode && <span className="text-[11px] text-muted-foreground">...</span>}
            <span className="text-[11px] text-muted-foreground tabular-nums">{formatSize(node.size)}</span>
          </button>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-52 rounded-xl border-border/50 shadow-xl shadow-black/10 glass-panel">
          {isDirectory && (
            <ContextMenuItem onClick={() => (onAnalyzeFromHere ? onAnalyzeFromHere(node.path) : onNavigate(node.path))} className="cursor-pointer">
              {t(language, "sizeTree.ctx.analyzeFromHere")}
            </ContextMenuItem>
          )}
          {isDirectory && (
            <ContextMenuItem onClick={() => onToggle(node.path)} className="cursor-pointer">
              {isExpanded ? t(language, "sizeTree.ctx.collapse") : t(language, "sizeTree.ctx.expand")}
            </ContextMenuItem>
          )}
          {isDirectory && (
            <ContextMenuItem onClick={() => void onRefreshNode(node.path)} className="cursor-pointer">
              {t(language, "sizeTree.ctx.refreshNode")}
            </ContextMenuItem>
          )}
          {onDeleteNode && (
            <ContextMenuItem
              onClick={() => onDeleteNode(node.path, node.kind, node.name)}
              className="cursor-pointer text-destructive focus:text-destructive focus:bg-destructive/10"
            >
              {t(language, "sizeTree.ctx.delete")}
            </ContextMenuItem>
          )}
          <ContextMenuItem onClick={() => void copyText(node.name)} className="cursor-pointer">
            {t(language, "sizeTree.ctx.copyName")}
          </ContextMenuItem>
          <ContextMenuItem onClick={() => void copyText(node.path)} className="cursor-pointer">
            {t(language, "sizeTree.ctx.copyPath")}
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>

      <div className="px-2" style={{ paddingLeft: `${level * 14 + 34}px` }}>
        <div className="h-1 rounded-full bg-secondary/50 overflow-hidden">
          <div className="h-full bg-primary/60" style={{ width: `${relativeShare}%` }} />
        </div>
      </div>

      {isExpanded && node.children.map((child) => (
        <TreeRow
          key={child.path}
          node={child}
          level={level + 1}
          currentPath={currentPath}
          rootSize={rootSize}
          language={language}
          expanded={expanded}
          loadingPaths={loadingPaths}
          onToggle={onToggle}
          onRefreshNode={onRefreshNode}
          onDeleteNode={onDeleteNode}
          onAnalyzeFromHere={onAnalyzeFromHere}
          onNavigate={onNavigate}
        />
      ))}
      {isExpanded && node.hasMoreChildren && (
        <div
          className="text-[11px] text-muted-foreground/80 px-2 py-1"
          style={{ paddingLeft: `${(level + 1) * 14 + 24}px` }}
        >
          {t(language, "sizeTree.moreFolders")}
        </div>
      )}
    </div>
  );
}

export function FolderTreePanel({ root, isLoading, currentPath, language, onNavigate, onAnalyzeFromHere, onLoadChildren, onDeleteNode }: FolderTreePanelProps) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [loadingPaths, setLoadingPaths] = useState<Set<string>>(new Set());

  const ancestorPaths = useMemo(() => {
    if (!root) return [];
    return collectAncestorPaths(root, currentPath) ?? [root.path];
  }, [root, currentPath]);

  useEffect(() => {
    if (ancestorPaths.length === 0) return;
    setExpanded((prev) => {
      const next = new Set(prev);
      for (const p of ancestorPaths) next.add(p);
      return next;
    });
  }, [ancestorPaths]);

  const handleToggle = async (nodePath: string) => {
    const node = findNode(root, nodePath);
    const shouldLoad = !!onLoadChildren && !!node && node.kind === "directory" && node.children.length === 0;

    if (shouldLoad) {
      setLoadingPaths((prev) => new Set(prev).add(nodePath));
      try {
        await onLoadChildren(nodePath);
      } finally {
        setLoadingPaths((prev) => {
          const next = new Set(prev);
          next.delete(nodePath);
          return next;
        });
      }
    }

    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(nodePath)) {
        next.delete(nodePath);
      } else {
        next.add(nodePath);
      }
      return next;
    });
  };

  const handleRefreshNode = async (nodePath: string) => {
    if (!onLoadChildren) return;
    setLoadingPaths((prev) => new Set(prev).add(nodePath));
    try {
      await onLoadChildren(nodePath);
    } finally {
      setLoadingPaths((prev) => {
        const next = new Set(prev);
        next.delete(nodePath);
        return next;
      });
    }
  };

  const findNode = (node: UsageTreeNode | null, nodePath: string): UsageTreeNode | null => {
    if (!node) return null;
    if (node.path === nodePath) return node;
    for (const child of node.children) {
      const found = findNode(child, nodePath);
      if (found) return found;
    }
    return null;
  };

  return (
    <div className="h-full border-r border-border/40 bg-background/50">
      <div className="h-10 px-3 flex items-center border-b border-border/40">
        <span className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">{t(language, "sizeTree.panelTitle")}</span>
      </div>
      <ScrollArea className="h-[calc(100%-2.5rem)]">
        <div className="p-2">
          {isLoading ? (
            <div className="text-xs text-muted-foreground px-2 py-1">{t(language, "sizeTree.loadingTree")}</div>
          ) : !root ? (
            <div className="text-xs text-muted-foreground px-2 py-1">{t(language, "sizeTree.treeUnavailable")}</div>
          ) : (
            <TreeRow
              node={root}
              level={0}
              currentPath={currentPath}
              language={language}
              rootSize={root.size}
              expanded={expanded}
              loadingPaths={loadingPaths}
              onToggle={handleToggle}
              onRefreshNode={handleRefreshNode}
              onDeleteNode={onDeleteNode}
              onAnalyzeFromHere={onAnalyzeFromHere}
              onNavigate={onNavigate}
            />
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
