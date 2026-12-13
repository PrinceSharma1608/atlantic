import { Suspense } from "react";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { HelpView } from "@/features/help/components/HelpView";

export default function HelpPage() {
  return (
    <Suspense fallback={<CardListSkeleton rows={2} />}>
      <HelpView />
    </Suspense>
  );
}
