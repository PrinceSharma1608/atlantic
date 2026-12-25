import type { QueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";
import { qk } from "./queryKeys";
import { API_ROUTES } from "./routes";

const ROUTE_PREFETCH_MAP: Record<string, Array<{ queryKey: readonly unknown[]; path: string; staleTime?: number }>> = {
  "/home": [{ queryKey: qk.dash.student, path: API_ROUTES.dash.student }],
  "/jobs": [{ queryKey: qk.placements.jobs, path: API_ROUTES.placements.jobs }],
  "/applications": [{ queryKey: qk.placements.applications, path: API_ROUTES.placements.applications }],
  "/profile": [
    { queryKey: qk.biodata.personal, path: API_ROUTES.biodata.personal },
    { queryKey: qk.biodata.degrees, path: API_ROUTES.biodata.degrees, staleTime: 300_000 },
  ],
  "/admin/dashboard": [{ queryKey: qk.dash.tpo(), path: API_ROUTES.dash.tpo }],
};

/** Prefetch primary React Query data for a navigation target on hover/focus/touch. */
export function prefetchRouteData(queryClient: QueryClient | undefined, href: string): void {
  if (!queryClient) return;
  const targets = ROUTE_PREFETCH_MAP[href];
  if (!targets) return;
  for (const target of targets) {
    void queryClient.prefetchQuery({
      queryKey: target.queryKey,
      queryFn: ({ signal }) => apiFetch(target.path, { signal }),
      staleTime: target.staleTime ?? 45_000,
    });
  }
}
