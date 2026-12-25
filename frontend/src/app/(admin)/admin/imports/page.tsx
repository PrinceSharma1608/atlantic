import dynamic from "next/dynamic";

const AdminImportsView = dynamic(
  () => import("@/features/admin/components/AdminImportsView").then((m) => m.AdminImportsView),
  { loading: () => <div className="bg-surface-muted h-64 animate-pulse rounded-lg" /> },
);

export default function AdminImportsPage() {
  return <AdminImportsView />;
}
