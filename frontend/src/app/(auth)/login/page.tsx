import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/features/auth/components/AuthShell";
import { LoginForm } from "@/features/auth/components/LoginForm";

export const metadata: Metadata = {
  title: "Log in",
};

export default function LoginPage() {
  return (
    <AuthShell variant="split">
      <Suspense fallback={<div className="h-64 animate-pulse rounded-sm bg-surface-muted" />}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
