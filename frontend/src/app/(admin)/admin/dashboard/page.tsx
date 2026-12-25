import dynamic from "next/dynamic";
import { DashboardData } from "@/components/providers/DashboardData";

const AdminDashboardView = dynamic(
  () => import("@/features/admin/components/AdminDashboardView").then((m) => m.AdminDashboardView),
  { loading: () => <div className="bg-surface-muted h-64 animate-pulse rounded-lg" /> },
);

export default function AdminDashboardPage() {
  return (
    <DashboardData role="tpo">
      <AdminDashboardView />
    </DashboardData>
  );
}
