import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthenticatedStudentShell } from "@/components/layout/AuthenticatedStudentShell";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  if (session.user.role === "tpo") {
    redirect("/admin/dashboard");
  }
  if (session.user.mustChangePassword) {
    redirect("/first-login/set-password");
  }
  if (!session.user.onboardingComplete) {
    redirect("/onboarding");
  }

  return <AuthenticatedStudentShell user={session.user}>{children}</AuthenticatedStudentShell>;
}
