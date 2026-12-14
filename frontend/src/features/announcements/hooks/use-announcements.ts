"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { qk } from "@/lib/api/queryKeys";
import { capabilities } from "@/lib/config/capabilities";
import type { AnnouncementItem, Paginated } from "@/types/domain";

export function useAnnouncementsQuery(cycleId: number | null, page = 1) {
  return useQuery({
    queryKey: [...qk.announcements(cycleId ?? "active"), page] as const,
    queryFn: () =>
      apiFetch<Paginated<AnnouncementItem>>("/announcements/", {
        params: { cycle: cycleId ?? undefined, page },
      }),
    enabled: cycleId !== null && capabilities.mockModules,
    staleTime: 60_000,
  });
}
