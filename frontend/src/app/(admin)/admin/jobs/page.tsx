import type { Metadata } from "next";
import { TpoJobsListView } from "@/features/admin/components/TpoJobsListView";

export const metadata: Metadata = {
  title: "TPO Job Postings",
};

export default function AdminJobsPage() {
  return <TpoJobsListView />;
}
