import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl, type FileSystemResponse, type FileItem } from "@shared/routes";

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
