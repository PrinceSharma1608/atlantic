import dynamic from "next/dynamic";
import type { Metadata } from "next";

const TpoJobDetailView = dynamic(
  () => import("@/features/admin/components/TpoJobDetailView").then((m) => m.TpoJobDetailView),
  { loading: () => <div className="bg-surface-muted h-64 animate-pulse rounded-lg" /> },
);

export const metadata: Metadata = {
  title: "Manage Job & Applicants",
};

export default async function AdminJobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const jobId = Number.parseInt(id, 10) || 0;
  return <TpoJobDetailView jobId={jobId} />;
}
