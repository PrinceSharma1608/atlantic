import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthenticatedAdminShell } from "@/components/layout/AuthenticatedAdminShell";
import { AuthenticatedStudentShell } from "@/components/layout/AuthenticatedStudentShell";
import { ReportIssueView } from "@/features/app-admin/components/ReportIssueView";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Report Issue · MUJ ATLANTIC",
};

export default async function ReportIssuePage() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  if (session.user.role === "tpo") {
    return (
      <AuthenticatedAdminShell user={session.user}>
        <ReportIssueView />
      </AuthenticatedAdminShell>
    );
  }
  return (
    <AuthenticatedStudentShell user={session.user}>
      <ReportIssueView />
    </AuthenticatedStudentShell>
  );
}
