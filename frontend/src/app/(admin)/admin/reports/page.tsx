import dynamic from "next/dynamic";
import type { Metadata } from "next";

const TpoReportsView = dynamic(
  () => import("@/features/tpo/components/TpoReportsView").then((m) => m.TpoReportsView),
  { loading: () => <div className="bg-surface-muted h-64 animate-pulse rounded-lg" /> },
);

export const metadata: Metadata = {
  title: "Reports · TPO Admin",
};

export default function AdminReportsPage() {
  return <TpoReportsView />;
}
