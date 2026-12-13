import type { Metadata } from "next";
import { AuthShell } from "@/features/auth/components/AuthShell";
import { ForgotPasswordVerifyForm } from "@/features/auth/components/ForgotPasswordVerifyForm";

export const metadata: Metadata = {
  title: "Verify code",
};

export default function ForgotPasswordVerifyPage() {
  return (
    <AuthShell variant="centered" cardMaxWidthClassName="max-w-lg">
      <ForgotPasswordVerifyForm />
    </AuthShell>
  );
}
