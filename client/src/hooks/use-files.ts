import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl, type FileSystemResponse, type FileItem, type FolderTreeResponse, type UsageTreeResponse } from "@shared/routes";

function parseWithLogging<T>(schema: any, data: unknown, label: string): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    console.error(`[Zod] ${label} validation failed:`, result.error.format());
    throw new Error(`Validation failed for ${label}`);
  }
  return result.data;
}

export function useFiles(path?: string) {
  return useQuery({
    queryKey: [api.files.list.path, path || "root"],
    queryFn: async () => {
      const url = new URL(api.files.list.path, window.location.origin);
      if (path) url.searchParams.append("path", path);

      const res = await fetch(url.toString(), { credentials: "include" });
      if (!res.ok) {
        if (res.status === 404) throw new Error("Directory not found");
        throw new Error("Failed to fetch files");
      }
      
      const data = await res.json();
      return parseWithLogging<FileSystemResponse>(
        api.files.list.responses[200], 
        data, 
        "files.list"
      );
    },
  });
}

export function useFolderTree(path?: string, depth = 4) {
  return useQuery({
    queryKey: [api.files.tree.path, path || "root", depth],
    queryFn: async () => {
      const url = new URL(api.files.tree.path, window.location.origin);
      if (path) url.searchParams.append("path", path);
      url.searchParams.append("depth", String(depth));

      const res = await fetch(url.toString(), { credentials: "include" });
      if (!res.ok) {
        if (res.status === 404) throw new Error("Directory not found");
        throw new Error("Failed to fetch folder tree");
      }

      const data = await res.json();
      return parseWithLogging<FolderTreeResponse>(
        api.files.tree.responses[200],
        data,
        "files.tree",
      );
    },
    staleTime: 30_000,
    enabled: !!path,
  });
}

export function useUsageTree(path?: string, depth = 4, showHidden?: boolean) {
  return useQuery({
    queryKey: [api.files.usageTree.path, path || "root", depth, showHidden ? "hidden:on" : "hidden:off"],
    queryFn: async () => {
      const url = new URL(api.files.usageTree.path, window.location.origin);
      if (path) url.searchParams.append("path", path);
      url.searchParams.append("depth", String(depth));
      if (typeof showHidden === "boolean") {
        url.searchParams.append("showHidden", String(showHidden));
      }

      const res = await fetch(url.toString(), { credentials: "include" });
      if (!res.ok) {
        if (res.status === 404) throw new Error("Directory not found");
        throw new Error("Failed to fetch usage tree");
      }

      const data = await res.json();
      return parseWithLogging<UsageTreeResponse>(
        api.files.usageTree.responses[200],
        data,
        "files.usageTree",
      );
    },
    staleTime: 20_000,
    enabled: !!path,
  });
}

export async function fetchUsageTree(path?: string, depth = 4) {
  const url = new URL(api.files.usageTree.path, window.location.origin);
  if (path) url.searchParams.append("path", path);
  url.searchParams.append("depth", String(depth));

  // Keep default behavior for callers that don't pass explicit setting.
  // Legacy signature uses hidden files preference from server settings.

  const res = await fetch(url.toString(), { credentials: "include" });
  if (!res.ok) {
    if (res.status === 404) throw new Error("Directory not found");
    throw new Error("Failed to fetch usage tree");
  }

  const data = await res.json();
  return parseWithLogging<UsageTreeResponse>(
    api.files.usageTree.responses[200],
    data,
    "files.usageTree",
  );
}

export async function fetchUsageTreeWithHidden(path?: string, depth = 4, showHidden?: boolean) {
  const url = new URL(api.files.usageTree.path, window.location.origin);
  if (path) url.searchParams.append("path", path);
  url.searchParams.append("depth", String(depth));
  if (typeof showHidden === "boolean") {
    url.searchParams.append("showHidden", String(showHidden));
  }

  const res = await fetch(url.toString(), { credentials: "include" });
  if (!res.ok) {
    if (res.status === 404) throw new Error("Directory not found");
    throw new Error("Failed to fetch usage tree");
  }

  const data = await res.json();
  return parseWithLogging<UsageTreeResponse>(
    api.files.usageTree.responses[200],
    data,
    "files.usageTree",
  );
}

export function useFileContent(path: string | null) {
  return useQuery({
    queryKey: [api.files.content.path, path],
    queryFn: async () => {
      if (!path) return null;
      const url = new URL(api.files.content.path, window.location.origin);
      url.searchParams.append("path", path);

      const res = await fetch(url.toString(), { credentials: "include" });
      if (!res.ok) {
        if (res.status === 404) throw new Error("File not found");
        throw new Error("Failed to fetch file content");
      }
      
      const data = await res.json();
      return parseWithLogging<{content: string}>(
        api.files.content.responses[200],
        data,
        "files.content"
      );
    },
    enabled: !!path,
  });
}

export function useCreateDirectory() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ path, name }: { path: string, name: string }) => {
      const validated = api.files.createDirectory.input.parse({ path, name });
      const res = await fetch(api.files.createDirectory.path, {
        method: api.files.createDirectory.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validated),
        credentials: "include",
      });
      
      if (!res.ok) throw new Error("Failed to create directory");
      return res.json();
    },
    onSuccess: (_, variables) => {
      // Invalidate the parent directory to refresh the list
      queryClient.invalidateQueries({ 
        queryKey: [api.files.list.path, variables.path || "root"] 
      });
    },
  });
}

export function useDeleteFile() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ path, parentPath }: { path: string, parentPath: string }) => {
      const validated = api.files.delete.input.parse({ path });
      const res = await fetch(api.files.delete.path, {
        method: api.files.delete.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validated),
        credentials: "include",
      });
      
      if (!res.ok) throw new Error("Failed to delete item");
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ 
        queryKey: [api.files.list.path, variables.parentPath || "root"] 
      });
    },
  });
}

export function useRenameFile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ path, newName }: { path: string; newName: string }) => {
      const validated = api.files.rename.input.parse({ path, newName });
      const res = await fetch(api.files.rename.path, {
        method: api.files.rename.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validated),
        credentials: "include",
      });

      if (!res.ok) throw new Error("Failed to rename item");
      return api.files.rename.responses[200].parse(await res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.files.list.path] });
      queryClient.invalidateQueries({ queryKey: [api.favorites.list.path] });
    },
  });
}

export function useDuplicateFile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ path }: { path: string }) => {
      const validated = api.files.duplicate.input.parse({ path });
      const res = await fetch(api.files.duplicate.path, {
        method: api.files.duplicate.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validated),
        credentials: "include",
      });

      if (!res.ok) throw new Error("Failed to duplicate item");
      return api.files.duplicate.responses[200].parse(await res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.files.list.path] });
    },
  });
}

export function useGitStatus(path?: string) {
  return useQuery({
    queryKey: ["/api/git/status", path || "root"],
    queryFn: async () => {
      if (!path) return { statuses: {} as Record<string, string> };
      const url = new URL("/api/git/status", window.location.origin);
      url.searchParams.append("path", path);
      const res = await fetch(url.toString(), { credentials: "include" });
      if (!res.ok) return { statuses: {} as Record<string, string> };
      return (await res.json()) as { statuses: Record<string, string> };
    },
    enabled: !!path,
    staleTime: 5_000,
  });
}

export async function moveItemsToTrash(
  paths: string[],
  onProgress?: (processed: number, total: number, currentPath: string) => void,
) {
  let processed = 0;
  for (const targetPath of paths) {
    const res = await fetch("/api/files/trash", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ paths: [targetPath] }),
    });

    if (!res.ok) throw new Error("Failed to move items to trash");
    processed += 1;
    onProgress?.(processed, paths.length, targetPath);
  }

  return { count: processed };
}

export async function undoLastTrash() {
  const res = await fetch("/api/files/trash/undo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to restore trash items");
  return (await res.json()) as { restored: number };
}

export async function deleteItemsPermanently(
  paths: string[],
  onProgress?: (processed: number, total: number, currentPath: string) => void,
) {
  const res = await fetch("/api/files/delete-batch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ paths }),
  });

  if (!res.ok) {
    throw new Error("Failed to permanently delete items");
  }

  const data = (await res.json()) as {
    deleted?: string[];
    failed?: Array<{ path: string; message: string }>;
    deletedCount?: number;
    failedCount?: number;
  };

  const deleted = data.deleted ?? [];
  deleted.forEach((targetPath, idx) => {
    onProgress?.(idx + 1, paths.length, targetPath);
  });

  return {
    count: data.deletedCount ?? deleted.length,
    deleted,
    failed: data.failed ?? [],
    failedCount: data.failedCount ?? 0,
  };
}

export async function copyItems(paths: string[], destinationDir: string) {
  const res = await fetch("/api/files/copy", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ paths, destinationDir }),
  });
  if (!res.ok) throw new Error("Failed to copy items");
  return (await res.json()) as { paths: string[] };
}

export async function moveItems(paths: string[], destinationDir: string) {
  const res = await fetch("/api/files/move", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ paths, destinationDir }),
  });
  if (!res.ok) throw new Error("Failed to move items");
  return (await res.json()) as { paths: string[] };
}

export async function batchRenameItems(paths: string[], prefix: string, startAt = 1, padding = 3) {
  const res = await fetch("/api/files/batch-rename", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ paths, prefix, startAt, padding }),
  });
  if (!res.ok) throw new Error("Failed to batch rename items");
  return (await res.json()) as { renamed: Array<{ oldPath: string; newPath: string }> };
}

export class ArchivePasswordRequiredError extends Error {
  constructor(message = "Archive password required") {
    super(message);
    this.name = "ArchivePasswordRequiredError";
  }
}

export async function openArchiveInTemp(sourcePath: string, password?: string) {
  const res = await fetch("/api/archive/open-temp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ sourcePath, password }),
  });

  if (res.status === 401) {
    const data = (await res.json()) as { passwordRequired?: boolean; message?: string };
    if (data.passwordRequired) {
      throw new ArchivePasswordRequiredError(data.message || "Archive password required");
    }
  }

  if (!res.ok) {
    const data = (await res.json().catch(() => ({ message: "Failed to open archive" }))) as { message?: string };
    throw new Error(data.message || "Failed to open archive");
  }

  return (await res.json()) as { mountPath: string };
}
