import type { Metadata } from "next";
import { AuthShell } from "@/features/auth/components/AuthShell";
import { ForgotPasswordEmailForm } from "@/features/auth/components/ForgotPasswordEmailForm";

export const metadata: Metadata = {
  title: "Forgot password",
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell variant="centered" cardMaxWidthClassName="max-w-lg">
      <ForgotPasswordEmailForm />
    </AuthShell>
  );
}
