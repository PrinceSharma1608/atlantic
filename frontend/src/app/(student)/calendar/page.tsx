import dynamic from "next/dynamic";

const CalendarView = dynamic(
  () => import("@/features/calendar/components/CalendarView").then((m) => m.CalendarView),
  { loading: () => <div className="bg-surface-muted h-64 animate-pulse rounded-lg" /> },
);

export default function CalendarPage() {
  return <CalendarView />;
}
