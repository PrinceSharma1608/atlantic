import type { Metadata } from "next";
import { StudentCorrectionsView } from "@/features/corrections/components/StudentCorrectionsView";

export const metadata: Metadata = {
  title: "Correction Requests · MUJ ATLANTIC",
};

export default function CorrectionsPage() {
  return <StudentCorrectionsView />;
}
