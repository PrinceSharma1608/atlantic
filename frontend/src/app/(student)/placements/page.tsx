import type { Metadata } from "next";
import { MyPlacementsView } from "@/features/applications/components/MyPlacementsView";

export const metadata: Metadata = {
  title: "Placements · MUJ ATLANTIC",
};

export default function PlacementsPage() {
  return <MyPlacementsView />;
}
