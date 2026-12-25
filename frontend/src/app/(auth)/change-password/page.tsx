import type { Metadata } from "next";
import { AuthShell } from "@/features/auth/components/AuthShell";
import { ChangePasswordForm } from "@/features/auth/components/ChangePasswordForm";

export const metadata: Metadata = {
  title: "Change Password · MUJ ATLANTIC",
};

export default function ChangePasswordPage() {
  return (
    <AuthShell variant="centered">
      <ChangePasswordForm />
    </AuthShell>
  );
}
