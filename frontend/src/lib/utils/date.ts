const IST_TIMEZONE = "Asia/Kolkata";

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: IST_TIMEZONE,
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: IST_TIMEZONE,
});

const relativeFormatter = new Intl.RelativeTimeFormat("en-IN", {
  numeric: "auto",
});

/** Format an ISO timestamp in Asia/Kolkata using en-IN conventions. */
export function formatDate(iso: string | Date, includeTime = false): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return "Invalid date";
  return includeTime ? dateTimeFormatter.format(date) : dateFormatter.format(date);
}

/** Return a human-readable relative string for events within 7 days, otherwise a formatted date. */
export function formatRelativeDate(iso: string | Date, now = new Date()): string {
  const target = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(target.getTime())) return "Invalid date";

  const diffMs = target.getTime() - now.getTime();
  const absMs = Math.abs(diffMs);
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

  if (absMs >= sevenDaysMs) {
    return dateFormatter.format(target);
  }

  const minutes = Math.round(diffMs / 60_000);
  if (Math.abs(minutes) < 60) {
    return relativeFormatter.format(minutes, "minute");
  }

  const hours = Math.round(diffMs / 3_600_000);
  if (Math.abs(hours) < 24) {
    return relativeFormatter.format(hours, "hour");
  }

  const days = Math.round(diffMs / 86_400_000);
  return relativeFormatter.format(days, "day");
}

/** Format remaining seconds as MM:SS for OTP and rate-limit countdowns. */
export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
