import { ApplicationDetailView } from "@/features/applications/components/ApplicationDetailView";

export default async function ApplicationDetailPage({
  params,
}: {
  params: Promise<{ jobId: string }>;
}) {
  const { jobId } = await params;
  return <ApplicationDetailView jobId={Number(jobId)} />;
}
