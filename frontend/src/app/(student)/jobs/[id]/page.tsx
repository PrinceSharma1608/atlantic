import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JobDetailView } from "@/features/jobs/components/JobDetailView";

export const metadata: Metadata = {
  title: "Drive Details",
};

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const numericId = Number.parseInt(id, 10);
  if (!Number.isFinite(numericId) || numericId <= 0) {
    notFound();
  }

  return <JobDetailView jobId={numericId} showBackLink />;
}
