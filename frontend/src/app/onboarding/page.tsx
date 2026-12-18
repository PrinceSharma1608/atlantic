import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { OnboardingWizard } from "@/features/onboarding/components/OnboardingWizard";

export const metadata: Metadata = {
  title: "Onboarding",
};

export default async function OnboardingPage() {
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
  if (session.user.onboardingComplete) {
    redirect("/home");
  }

  return <OnboardingWizard initialUser={session.user} />;
}
