import { redirect } from "next/navigation";
import { AuthenticatedAdminShell } from "@/components/layout/AuthenticatedAdminShell";
import { getSession } from "@/lib/auth/session";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  if (session.user.role !== "tpo") {
    redirect("/home");
  }

  return <AuthenticatedAdminShell user={session.user}>{children}</AuthenticatedAdminShell>;
}
