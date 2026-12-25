export interface ServerTimingEntry {
  name: string;
  dur: number;
  desc?: string;
}

export function isServerTimingEnabled(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.ENABLE_SERVER_TIMING === "true";
}

export function formatServerTiming(entries: ServerTimingEntry[]): string {
  return entries
    .filter((e) => Number.isFinite(e.dur) && e.dur >= 0)
    .map((e) => {
      const dur = e.dur.toFixed(1);
      return e.desc ? `${e.name};dur=${dur};desc="${e.desc.replace(/"/g, "")}"` : `${e.name};dur=${dur}`;
    })
    .join(", ");
}

export function applyServerTiming(headers: Headers, entries: ServerTimingEntry[]): void {
  if (!isServerTimingEnabled() || entries.length === 0) return;
  const formatted = formatServerTiming(entries);
  if (formatted) {
    headers.set("Server-Timing", formatted);
  }
}
