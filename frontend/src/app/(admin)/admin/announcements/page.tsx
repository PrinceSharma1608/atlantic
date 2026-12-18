import type { Metadata } from "next";
import { TpoAnnouncementsView } from "@/features/tpo/components/TpoAnnouncementsView";

export const metadata: Metadata = {
  title: "Announcements · TPO Admin",
};

export default function AdminAnnouncementsPage() {
  return <TpoAnnouncementsView />;
}
