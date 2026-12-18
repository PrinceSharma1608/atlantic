import type { CalendarEvent } from "@/types/domain";

function formatUtcIcsDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "19700101T000000Z";
  }
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function resolveEndIso(startsAt: string, endsAt: string | null): string {
  if (endsAt) {
    return endsAt;
  }
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime())) {
    return startsAt;
  }
  return new Date(start.getTime() + 60 * 60 * 1000).toISOString();
}

export function buildIcsContent(event: CalendarEvent): string {
  const uid = `muj-atlantic-event-${event.id}@muj.manipal.edu`;
  const dtStamp = formatUtcIcsDate(event.startsAt);
  const dtStart = formatUtcIcsDate(event.startsAt);
  const dtEnd = formatUtcIcsDate(resolveEndIso(event.startsAt, event.endsAt));
  const summary = escapeIcsText(event.title);
  const description = escapeIcsText(
    event.jobId
      ? `MUJ ATLANTIC placement ${event.type} (Drive #${event.jobId})`
      : `MUJ ATLANTIC placement ${event.type}`
  );

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//MUJ ATLANTIC//Placement Portal//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    `CATEGORIES:${event.type.toUpperCase()}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

export function getIcsFilename(event: CalendarEvent): string {
  const slug = event.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${slug || `atlantic-event-${event.id}`}.ics`;
}

export function downloadEventIcs(event: CalendarEvent): void {
  const content = buildIcsContent(event);
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = getIcsFilename(event);
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
