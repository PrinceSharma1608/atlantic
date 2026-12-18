import type { Metadata } from "next";
import { TpoReportsView } from "@/features/tpo/components/TpoReportsView";

export const metadata: Metadata = {
  title: "Reports · TPO Admin",
};

export default function AdminReportsPage() {
  return <TpoReportsView />;
}
