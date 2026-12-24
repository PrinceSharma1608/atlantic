import { Flyer } from "@/components/feedback/Flyer";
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
      <Suspense fallback={<Flyer />}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
