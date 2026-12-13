import type { Metadata } from "next";
import { Suspense } from "react";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { NotificationsView } from "@/features/notifications/components/NotificationsView";

export const metadata: Metadata = {
  title: "Notifications",
};

export default function NotificationsPage() {
  return (
    <Suspense fallback={<CardListSkeleton rows={4} />}>
      <NotificationsView />
    </Suspense>
  );
}
