import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthShell } from "@/features/auth/components/AuthShell";
import { SetPasswordForm } from "@/features/auth/components/SetPasswordForm";

export const metadata: Metadata = {
  title: "Set password",
};

export default async function FirstLoginSetPasswordPage() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  if (!session.user.mustChangePassword) {
    redirect(session.user.onboardingComplete ? "/home" : "/onboarding");
  }

  return (
    <AuthShell variant="centered" cardMaxWidthClassName="max-w-lg">
      <SetPasswordForm />
    </AuthShell>
  );
}
