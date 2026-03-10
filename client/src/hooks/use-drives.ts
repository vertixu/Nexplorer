import { useQuery } from "@tanstack/react-query";
import { api, type Drive } from "@shared/routes";

function parseWithLogging<T>(schema: any, data: unknown, label: string): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    console.error(`[Zod] ${label} validation failed:`, result.error.format());
    throw new Error(`Validation failed for ${label}`);
  }
  return result.data;
}

export function useDrives() {
  return useQuery({
    queryKey: [api.drives.list.path],
    queryFn: async () => {
      const res = await fetch(api.drives.list.path, { credentials: "include" });
      if (!res.ok) {
        throw new Error("Failed to fetch drives");
      }
      
      const data = await res.json();
      return parseWithLogging<Drive[]>(
        api.drives.list.responses[200],
        data,
        "drives.list"
      );
    },
  });
}
