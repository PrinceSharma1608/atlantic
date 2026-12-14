"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { qk } from "@/lib/api/queryKeys";
import { capabilities } from "@/lib/config/capabilities";
import type { CalendarEvent } from "@/types/domain";

export function useCalendarEventsQuery(from: string, to: string) {
  return useQuery({
    queryKey: qk.calendar(from, to),
    queryFn: () =>
      apiFetch<CalendarEvent[]>(
        `/calendar/events/?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
      ),
    staleTime: 60_000,
    enabled: capabilities.mockModules,
  });
}
