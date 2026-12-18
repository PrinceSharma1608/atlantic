import type { Metadata } from "next";
import { TpoCorrectionsView } from "@/features/tpo/components/TpoCorrectionsView";

export const metadata: Metadata = {
  title: "Correction Requests · TPO Admin",
};

export default function AdminCorrectionsPage() {
  return <TpoCorrectionsView />;
}
