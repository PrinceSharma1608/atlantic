import type { Metadata } from "next";
import { TpoCreateJobView } from "@/features/admin/components/TpoCreateJobView";

export const metadata: Metadata = {
  title: "Create Job Posting",
};

export default function AdminCreateJobPage() {
  return <TpoCreateJobView />;
}
