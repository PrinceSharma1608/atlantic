import type { Metadata } from "next";
import { TpoBatchesSemestersView } from "@/features/tpo/components/TpoBatchesSemestersView";

export const metadata: Metadata = {
  title: "Batches & Semesters · TPO Admin",
};

export default function AdminSettingsPage() {
  return <TpoBatchesSemestersView />;
}
