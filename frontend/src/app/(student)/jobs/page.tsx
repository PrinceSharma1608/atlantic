import type { Metadata } from "next";
import { Suspense } from "react";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { JobsExplorer } from "@/features/jobs/components/JobsExplorer";

export const metadata: Metadata = {
  title: "Jobs",
};

export default function JobsPage() {
  return (
    <Suspense fallback={<CardListSkeleton rows={4} />}>
      <JobsExplorer />
    </Suspense>
  );
}
