import { dehydrate, HydrationBoundary, QueryClient, type QueryKey } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { getSession, fetchJsonWithToken } from "@/lib/auth/session";
import { getServerEnv } from "@/lib/config/env";
import { capabilities } from "@/lib/config/capabilities";
import { API_ROUTES } from "@/lib/api/routes";
import { qk } from "@/lib/api/queryKeys";

export async function DashboardData({
  role,
  children,
}: {
  role: "student" | "tpo";
  children: ReactNode;
}) {
  if (!capabilities.realMode) return children;
  const session = await getSession();
  if (
    !session ||
    session.user.role !== role ||
    session.user.mustChangePassword ||
    !session.user.onboardingComplete
  )
    return children;

  // Keep authenticated data local to this render. Failed requests fall back to the normal browser queries.
  const client = new QueryClient();
  const { backendUrl } = getServerEnv();
  const load = (queryKey: QueryKey, path: string) =>
    client.prefetchQuery({
      queryKey,
      retry: false,
      queryFn: async () => {
        const { data } = await fetchJsonWithToken(
          backendUrl + path,
          session.token,
          undefined,
          2500,
        );
        if (!data) throw new Error("Dashboard unavailable");
        return data;
      },
    });
  if (role === "student") await load(qk.dash.student, API_ROUTES.dash.student);
  else
    await Promise.all([
      load(qk.dash.tpo(), API_ROUTES.dash.tpo),
      load(qk.tpo.options, API_ROUTES.tpo.options),
    ]);
  return <HydrationBoundary state={dehydrate(client)}>{children}</HydrationBoundary>;
}
