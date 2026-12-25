import type { ReactNode } from "react";

/**
 * Non-blocking wrapper: client React Query fetches dashboard data with skeletons
 * shown immediately instead of blocking SSR HTML on upstream Django calls.
 */
export function DashboardData({
  children,
}: {
  role: "student" | "tpo";
  children: ReactNode;
}) {
  return children;
}
