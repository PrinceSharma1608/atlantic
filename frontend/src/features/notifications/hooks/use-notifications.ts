"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { qk } from "@/lib/api/queryKeys";
import { API_ROUTES } from "@/lib/api/routes";
import { capabilities } from "@/lib/config/capabilities";
import { NOTIFICATION_POLL_INTERVAL_MS } from "@/lib/config/constants";
import type { NotificationItem, Paginated, StudentNotificationsResponse } from "@/types/domain";

export function useStudentNotificationsFeedQuery(
  limit = 50,
  offset = 0,
  enabled = true,
  announcementsOnly = false,
) {
  return useQuery({
    queryKey: ["notifications", "feed", limit, offset, announcementsOnly] as const,
    queryFn: () =>
      apiFetch<StudentNotificationsResponse>(API_ROUTES.notifications.list, {
        params: { limit, offset, ...(announcementsOnly ? { type: "ANNOUNCEMENT" } : {}) },
      }),
    staleTime: 30_000,
    enabled: enabled && capabilities.notificationsFeed,
  });
}

export type NotificationStatusTab = "new" | "history";

/** Poll unread notification count every 45 s while tab is visible. */
export function useUnreadCountQuery() {
  return useQuery({
    queryKey: qk.unread,
    queryFn: () => apiFetch<{ count: number }>("/notifications/unread-count/"),
    staleTime: 30_000,
    enabled: capabilities.mockModules,
    refetchInterval: () =>
      typeof document !== "undefined" && document.visibilityState === "hidden"
        ? false
        : NOTIFICATION_POLL_INTERVAL_MS,
  });
}

export function useNotificationsQuery(status: NotificationStatusTab, page = 1) {
  return useQuery({
    queryKey: [...qk.notifications(status), page] as const,
    queryFn: () =>
      apiFetch<Paginated<NotificationItem>>("/notifications/", {
        params: { status, page },
      }),
    staleTime: 30_000,
    enabled: capabilities.mockModules,
  });
}

export function useMarkNotificationReadMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      apiFetch<{ ok: boolean }>(`/notifications/${id}/read/`, { method: "POST" }),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: qk.unread });
      const previousUnread = queryClient.getQueryData<{ count: number }>(qk.unread);
      if (previousUnread && previousUnread.count > 0) {
        queryClient.setQueryData<{ count: number }>(qk.unread, {
          count: Math.max(0, previousUnread.count - 1),
        });
      }
      // Optimistically remove from "new" pages in cache
      queryClient.setQueriesData<Paginated<NotificationItem>>(
        { queryKey: qk.notifications("new") },
        (old) => {
          if (!old) return old;
          const existed = old.results.some((item) => item.id === id);
          if (!existed) return old;
          return {
            ...old,
            count: Math.max(0, old.count - 1),
            results: old.results.filter((item) => item.id !== id),
          };
        },
      );
      return { previousUnread };
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.previousUnread) {
        queryClient.setQueryData(qk.unread, ctx.previousUnread);
      }
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.notifications("new") }),
        queryClient.invalidateQueries({ queryKey: qk.notifications("history") }),
        queryClient.invalidateQueries({ queryKey: qk.unread }),
        queryClient.invalidateQueries({ queryKey: qk.dashboard }),
      ]);
    },
  });
}

export function useMarkAllReadMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch<{ ok: boolean }>("/notifications/read-all/", { method: "POST" }),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: qk.unread });
      const previousUnread = queryClient.getQueryData<{ count: number }>(qk.unread);
      queryClient.setQueryData<{ count: number }>(qk.unread, { count: 0 });
      return { previousUnread };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previousUnread) {
        queryClient.setQueryData(qk.unread, ctx.previousUnread);
      }
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.notifications("new") }),
        queryClient.invalidateQueries({ queryKey: qk.notifications("history") }),
        queryClient.invalidateQueries({ queryKey: qk.unread }),
        queryClient.invalidateQueries({ queryKey: qk.dashboard }),
      ]);
    },
  });
}
