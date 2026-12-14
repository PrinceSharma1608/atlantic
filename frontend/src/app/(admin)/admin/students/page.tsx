import { Suspense } from "react";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { AdminStudentsView } from "@/features/admin/components/AdminStudentsView";

export default function AdminStudentsPage() {
  return (
    <Suspense fallback={<CardListSkeleton rows={4} />}>
      <AdminStudentsView />
    </Suspense>
  );
}
