import type { Metadata } from "next";
import { AuthShell } from "@/features/auth/components/AuthShell";
import { ForgotPasswordNewForm } from "@/features/auth/components/ForgotPasswordNewForm";

export const metadata: Metadata = {
  title: "New password",
};

export default function ForgotPasswordNewPage() {
  return (
    <AuthShell variant="centered" cardMaxWidthClassName="max-w-lg">
      <ForgotPasswordNewForm />
    </AuthShell>
  );
}
