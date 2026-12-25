import { DashboardData } from "@/components/providers/DashboardData";
import { AdminDashboardView } from "@/features/admin/components/AdminDashboardView";

export default function AdminDashboardPage() {
  return (
    <DashboardData role="tpo">
      <AdminDashboardView />
    </DashboardData>
  );
}
