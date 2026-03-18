import { useQuery } from "@tanstack/react-query";
import { api, type Places } from "@shared/routes";

export function usePlaces() {
  return useQuery({
    queryKey: [api.places.get.path],
    queryFn: async () => {
      const res = await fetch(api.places.get.path, { credentials: "include" });
      if (!res.ok) {
        throw new Error("Failed to fetch user places");
      }

      const data = await res.json();
      return api.places.get.responses[200].parse(data) as Places;
    },
  });
}
