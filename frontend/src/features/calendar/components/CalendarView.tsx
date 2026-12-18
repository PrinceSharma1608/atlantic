"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Briefcase,
  Calendar as CalendarIcon,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
} from "lucide-react";
import { motion } from "framer-motion";
import { ComingSoonState } from "@/components/feedback/ComingSoonState";
import { EmptyState } from "@/components/feedback/EmptyState";
import { capabilities } from "@/lib/config/capabilities";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { toast } from "@/components/feedback/toaster";
import { PageHeader } from "@/components/layout/PageHeader";
import {
  fadeUp,
  interactiveHover,
  interactiveTap,
  staggerContainer,
} from "@/components/motion/variants";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCalendarEventsQuery } from "@/features/calendar/hooks/use-calendar";
import { useSupportsHover } from "@/hooks/use-media-query";
import { isApiError } from "@/lib/api/errors";
import { cn } from "@/lib/utils/cn";
import { formatDate } from "@/lib/utils/date";
import { downloadEventIcs } from "@/lib/utils/ics";
import type { CalendarEvent } from "@/types/domain";

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const EVENT_TYPE_META: Record<
  CalendarEvent["type"],
  { label: string; variant: NonNullable<BadgeProps["variant"]> }
> = {
  deadline: { label: "Deadline", variant: "danger" },
  test: { label: "Test", variant: "warning" },
  interview: { label: "Interview", variant: "info" },
  event: { label: "Event", variant: "success" },
};

function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function fromDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y ?? 2026, (m ?? 12) - 1, d ?? 1);
}

function getMonthBounds(monthCursor: Date): { from: string; to: string; daysInMonth: number } {
  const year = monthCursor.getFullYear();
  const month = monthCursor.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const from = `${year}-${String(month + 1).padStart(2, "0")}-01`;
  const to = `${year}-${String(month + 1).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`;
  return { from, to, daysInMonth };
}

function formatMonthHeading(date: Date): string {
  return date.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

function getInitialAnchorDate(): Date {
  const now = new Date();
  // Default to current OS date cleanly (December 2026 aligns with seeded placement events).
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/** Placement calendar: desktop month grid + agenda panel; mobile week strip + agenda list + .ics export. */
export function CalendarView() {
  if (!capabilities.mockModules) {
    return (
      <div className="space-y-6">
        <PageHeader title="Calendar" description="Placement tests, interviews & deadlines" />
        <ComingSoonState
          title="Placement calendar is coming soon"
          description="Scheduled test dates and interview slots will appear here once backend events launch."
        />
      </div>
    );
  }
  return <CalendarViewInner />;
}

function CalendarViewInner() {
  const supportsHover = useSupportsHover();
  const [initialAnchor] = useState<Date>(getInitialAnchorDate);
  const [monthCursor, setMonthCursor] = useState<Date>(
    () => new Date(initialAnchor.getFullYear(), initialAnchor.getMonth(), 1)
  );
  const [weekAnchorKey, setWeekAnchorKey] = useState<string>(() => toDateKey(initialAnchor));
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);

  const { from, to, daysInMonth } = useMemo(() => getMonthBounds(monthCursor), [monthCursor]);
  const eventsQuery = useCalendarEventsQuery(from, to);

  const events = useMemo(() => eventsQuery.data ?? [], [eventsQuery.data]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const event of events) {
      const key = event.startsAt.slice(0, 10);
      const list = map.get(key) ?? [];
      list.push(event);
      map.set(key, list);
    }
    return map;
  }, [events]);

  const visibleEvents = useMemo(() => {
    if (!selectedDayKey) {
      return events;
    }
    return eventsByDay.get(selectedDayKey) ?? [];
  }, [events, eventsByDay, selectedDayKey]);

  const monthGridCells = useMemo(() => {
    const firstWeekday = new Date(
      monthCursor.getFullYear(),
      monthCursor.getMonth(),
      1
    ).getDay();
    const cells: Array<{ key: string; date: Date; dayNumber: number } | null> = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const date = new Date(monthCursor.getFullYear(), monthCursor.getMonth(), day);
      cells.push({ key: toDateKey(date), date, dayNumber: day });
    }
    return cells;
  }, [daysInMonth, monthCursor]);

  const weekStripDays = useMemo(() => {
    const anchor = fromDateKey(weekAnchorKey);
    const sunday = new Date(anchor);
    sunday.setDate(anchor.getDate() - anchor.getDay());
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(sunday);
      date.setDate(sunday.getDate() + index);
      return {
        key: toDateKey(date),
        date,
        weekday: WEEKDAY_LABELS[date.getDay()],
        dayNumber: date.getDate(),
      };
    });
  }, [weekAnchorKey]);

  const stepMonth = (delta: number) => {
    const next = new Date(monthCursor.getFullYear(), monthCursor.getMonth() + delta, 1);
    setMonthCursor(next);
    setWeekAnchorKey(toDateKey(next));
    setSelectedDayKey(null);
  };

  const stepWeek = (deltaDays: number) => {
    const next = fromDateKey(weekAnchorKey);
    next.setDate(next.getDate() + deltaDays);
    setWeekAnchorKey(toDateKey(next));
    setMonthCursor(new Date(next.getFullYear(), next.getMonth(), 1));
    setSelectedDayKey(null);
  };

  const handleToggleDay = (dayKey: string) => {
    setSelectedDayKey((current) => (current === dayKey ? null : dayKey));
    setWeekAnchorKey(dayKey);
  };

  const handleExportIcs = (event: CalendarEvent) => {
    downloadEventIcs(event);
    toast.success("Calendar invite downloaded", `${event.title} saved as .ics`);
  };

  const todayKey = toDateKey(initialAnchor);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Placement calendar"
        description="Upcoming online tests, interview slots, and application deadlines."
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setMonthCursor(
                  new Date(initialAnchor.getFullYear(), initialAnchor.getMonth(), 1)
                );
                setWeekAnchorKey(todayKey);
                setSelectedDayKey(null);
              }}
            >
              This month
            </Button>
          </div>
        }
      />

      {eventsQuery.isLoading ? <CardListSkeleton rows={3} /> : null}

      {!eventsQuery.isLoading && eventsQuery.isError ? (
        <ErrorState
          title="Could not load calendar events"
          message={
            isApiError(eventsQuery.error)
              ? eventsQuery.error.message
              : "Please try refreshing your schedule."
          }
          requestId={isApiError(eventsQuery.error) ? eventsQuery.error.requestId : undefined}
          onRetry={() => void eventsQuery.refetch()}
        />
      ) : null}

      {!eventsQuery.isLoading && !eventsQuery.isError ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
          {/* Desktop (>= md) month grid */}
          <Card className="hidden md:col-span-7 md:block lg:col-span-7">
            <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0 pb-4">
              <CardTitle className="text-lg">{formatMonthHeading(monthCursor)}</CardTitle>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  aria-label="Previous month"
                  onClick={() => stepMonth(-1)}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  aria-label="Next month"
                  onClick={() => stepMonth(1)}
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground">
                {WEEKDAY_LABELS.map((day) => (
                  <div key={day} className="py-1.5">
                    {day}
                  </div>
                ))}
              </div>
              <div className="mt-1 grid grid-cols-7 gap-1.5">
                {monthGridCells.map((cell, idx) => {
                  if (!cell) {
                    return <div key={`empty-${idx}`} className="min-h-[68px] rounded-sm" />;
                  }
                  const dayEvents = eventsByDay.get(cell.key) ?? [];
                  const isSelected = selectedDayKey === cell.key;
                  const isToday = cell.key === todayKey;

                  return (
                    <button
                      key={cell.key}
                      type="button"
                      onClick={() => handleToggleDay(cell.key)}
                      aria-pressed={isSelected}
                      aria-label={`${cell.date.toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                      })}, ${dayEvents.length} ${dayEvents.length === 1 ? "event" : "events"}`}
                      className={cn(
                        "flex min-h-[68px] flex-col items-start justify-between rounded-sm border p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isSelected
                          ? "border-primary bg-primary-soft text-foreground"
                          : "border-border bg-surface hover:bg-muted/60",
                        isToday && !isSelected && "border-primary/60"
                      )}
                    >
                      <span
                        className={cn(
                          "inline-flex h-6 w-6 items-center justify-center rounded-pill text-xs font-semibold",
                          isToday
                            ? "bg-primary text-primary-foreground"
                            : "text-foreground"
                        )}
                      >
                        {cell.dayNumber}
                      </span>
                      {dayEvents.length > 0 ? (
                        <div className="flex w-full flex-wrap items-center gap-1 pt-1">
                          {dayEvents.slice(0, 3).map((ev) => (
                            <span
                              key={ev.id}
                              className={cn(
                                "h-2 w-2 rounded-pill",
                                ev.type === "deadline" && "bg-danger",
                                ev.type === "test" && "bg-warning",
                                ev.type === "interview" && "bg-info",
                                ev.type === "event" && "bg-success"
                              )}
                              title={ev.title}
                            />
                          ))}
                          {dayEvents.length > 3 ? (
                            <span className="text-[10px] font-medium text-muted-foreground">
                              +{dayEvents.length - 3}
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Mobile (< md) week strip */}
          <Card className="md:hidden">
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
              <CardTitle className="text-base">{formatMonthHeading(monthCursor)}</CardTitle>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  aria-label="Previous week"
                  onClick={() => stepWeek(-7)}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  aria-label="Next week"
                  onClick={() => stepWeek(7)}
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="grid grid-cols-7 gap-1">
                {weekStripDays.map((day) => {
                  const dayEvents = eventsByDay.get(day.key) ?? [];
                  const isSelected = selectedDayKey === day.key;
                  const isToday = day.key === todayKey;

                  return (
                    <button
                      key={day.key}
                      type="button"
                      onClick={() => handleToggleDay(day.key)}
                      aria-pressed={isSelected}
                      aria-label={`${day.weekday} ${day.dayNumber}, ${dayEvents.length} events`}
                      className={cn(
                        "flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-sm border px-1 py-1.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isSelected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-surface text-foreground",
                        isToday && !isSelected && "border-primary/70 bg-primary-soft/50"
                      )}
                    >
                      <span className="text-[11px] font-medium opacity-80">
                        {day.weekday}
                      </span>
                      <span className="text-sm font-semibold">{day.dayNumber}</span>
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-pill",
                          dayEvents.length > 0
                            ? isSelected
                              ? "bg-primary-foreground"
                              : "bg-primary"
                            : "bg-transparent"
                        )}
                      />
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Agenda list / side panel */}
          <div className="space-y-3 md:col-span-5 lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-foreground">
                {selectedDayKey
                  ? `Schedule for ${formatDate(selectedDayKey)}`
                  : `All events in ${formatMonthHeading(monthCursor)}`}
              </h2>
              {selectedDayKey ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedDayKey(null)}
                >
                  Show all month
                </Button>
              ) : null}
            </div>

            {visibleEvents.length === 0 ? (
              <EmptyState
                icon={CalendarIcon}
                title={selectedDayKey ? "No events on this day" : "No scheduled events this month"}
                description={
                  selectedDayKey
                    ? "Select another highlighted date or view all events for this month."
                    : "When drives announce tests, interviews, or deadlines, they will appear here."
                }
                action={
                  selectedDayKey
                    ? {
                        label: "Show all month",
                        onClick: () => setSelectedDayKey(null),
                      }
                    : {
                        label: "Browse open drives",
                        href: "/jobs",
                      }
                }
              />
            ) : (
              <motion.ul
                variants={staggerContainer}
                initial="hidden"
                animate="show"
                className="space-y-3"
              >
                {visibleEvents.map((event) => {
                  const meta = EVENT_TYPE_META[event.type];
                  return (
                    <motion.li
                      key={event.id}
                      variants={fadeUp}
                      whileHover={supportsHover ? interactiveHover : undefined}
                      whileTap={interactiveTap}
                      className="rounded-md border border-border bg-surface p-4 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <Badge variant={meta.variant}>{meta.label}</Badge>
                        {event.jobId ? (
                          <Link
                            href={`/jobs/${event.jobId}`}
                            className="inline-flex min-h-[32px] items-center gap-1 text-xs font-medium text-primary hover:underline"
                          >
                            <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Drive #{event.jobId}</span>
                          </Link>
                        ) : null}
                      </div>

                      <h3 className="mt-2 text-base font-semibold text-foreground">
                        {event.title}
                      </h3>

                      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                        <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>
                          {formatDate(event.startsAt, true)}
                          {event.endsAt ? ` – ${formatDate(event.endsAt, true)}` : ""}
                        </span>
                      </p>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleExportIcs(event)}
                        >
                          <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                          <span>Add to calendar</span>
                        </Button>
                      </div>
                    </motion.li>
                  );
                })}
              </motion.ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
