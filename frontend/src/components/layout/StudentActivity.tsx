"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { API_ROUTES } from "@/lib/api/routes";
import { qk } from "@/lib/api/queryKeys";
import { capabilities } from "@/lib/config/capabilities";

type Activity = { jobs: number[]; notifications: number | null; announcements: number | null };
type Section = keyof Activity;
const Reader = createContext("");
const Dots = createContext<Partial<Record<Section, boolean>>>({});
const changed = "atlantic:seen";
const memory = new Map<string, string>();
function subscribe(refresh: () => void) {
  window.addEventListener("storage", refresh);
  window.addEventListener(changed, refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener(changed, refresh);
  };
}
function read(key: string) {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return memory.get(key) ?? "";
  }
}
function useSeen(key: string) {
  return useSyncExternalStore(
    subscribe,
    () => read(key),
    () => "",
  );
}

// Only a successfully rendered list can mark entries seen.
export function useMarkSeen(section: Section, value: string | number | undefined) {
  const reader = useContext(Reader);
  useEffect(() => {
    if (!reader || value === undefined) return;
    const key = reader + section;
    function save() {
      if (document.hidden) return;
      const previous = read(key);
      if (previous === String(value) || (typeof value === "number" && Number(previous) >= value))
        return;
      try {
        localStorage.setItem(key, String(value));
      } catch {
        memory.set(key, String(value));
      }
      window.dispatchEvent(new Event(changed));
    }
    save();
    document.addEventListener("visibilitychange", save);
    return () => document.removeEventListener("visibilitychange", save);
  }, [reader, section, value]);
}

export function StudentActivity({ userId, children }: { userId: string; children: ReactNode }) {
  const client = useQueryClient();
  const reader = capabilities.realMode && userId ? "atlantic:seen:" + userId + ":" : "";
  const { data } = useQuery({
    queryKey: ["student-activity", userId],
    queryFn: ({ signal }) => apiFetch<Activity>(API_ROUTES.notifications.activity, { signal }),
    enabled: !!reader,
    staleTime: 60_000,
    refetchInterval: (query) => (query.state.status === "error" ? 120_000 : 60_000),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const previous = useRef<Activity | undefined>(undefined);
  useEffect(() => {
    if (!data) return;
    const prior = previous.current;
    previous.current = data;
    // The first poll sets a baseline. Lists already fetch when opened.
    if (!prior) return;
    if (prior.notifications !== data.notifications || prior.announcements !== data.announcements) {
      void client.invalidateQueries({ queryKey: ["notifications", "feed"] });
    }
    const jobsChanged = prior.jobs.join() !== data.jobs.join();
    if (jobsChanged) {
      void client.invalidateQueries({ queryKey: qk.placements.jobs });
    }
    if (jobsChanged || prior.announcements !== data.announcements) {
      void client.invalidateQueries({ queryKey: qk.dash.student });
    }
  }, [client, data]);
  const jobs = new Set(useSeen(reader + "jobs").split(","));
  const notices = Number(useSeen(reader + "announcements"));
  const feed = Number(useSeen(reader + "notifications"));
  const dots = {
    jobs: data?.jobs.some((id) => !jobs.has(String(id))),
    announcements: (data?.announcements ?? 0) > notices,
    notifications: (data?.notifications ?? 0) > feed,
  };
  return (
    <Reader.Provider value={reader}>
      <Dots.Provider value={dots}>{children}</Dots.Provider>
    </Reader.Provider>
  );
}
export function ActivityDot({ section }: { section: string }) {
  const dots = useContext(Dots);
  if (!dots[section as Section]) return null;
  return (
    <span
      data-activity={section}
      role="img"
      aria-label={"New " + section}
      className="ring-background absolute -top-1 -right-1 size-2.5 rounded-full bg-orange-500 ring-2"
    />
  );
}
