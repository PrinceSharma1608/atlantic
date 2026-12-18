import type { Metadata } from "next";
import { TpoJobDetailView } from "@/features/admin/components/TpoJobDetailView";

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
