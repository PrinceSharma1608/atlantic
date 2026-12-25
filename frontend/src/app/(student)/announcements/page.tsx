import dynamic from "next/dynamic";

const AnnouncementsView = dynamic(
  () =>
    import("@/features/announcements/components/AnnouncementsView").then(
      (m) => m.AnnouncementsView,
    ),
  { loading: () => <div className="bg-surface-muted h-64 animate-pulse rounded-lg" /> },
);

export default function AnnouncementsPage() {
  return <AnnouncementsView />;
}
