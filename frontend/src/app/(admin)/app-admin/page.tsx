import type { Metadata } from "next";
import { AppAdminDashboardView } from "@/features/app-admin/components/AppAdminDashboardView";

export const metadata: Metadata = {
  title: "App Admin Dashboard · MUJ ATLANTIC",
};

export default function AppAdminDashboardPage() {
  return <AppAdminDashboardView />;
}
