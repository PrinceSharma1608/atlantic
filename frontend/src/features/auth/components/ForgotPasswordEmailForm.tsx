"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AlertCircle, Mail } from "lucide-react";
import { motion } from "framer-motion";
import { fadeUp } from "@/components/motion/variants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Stepper } from "@/components/ui/Stepper";
import { loginEmailSchema } from "@/lib/validation/email";
import { isApiError, useResetPasswordMutation } from "@/features/auth/hooks/use-auth";
import { useResetPasswordStore } from "@/features/auth/stores/reset-password-store";

const RESET_STEPS = [
  { id: "email", title: "Email" },
  { id: "verify", title: "Verify OTP" },
  { id: "new", title: "New password" },
];

const schema = z.object({
  email: loginEmailSchema,
});

type Values = z.infer<typeof schema>;

/** Forgot-password Step 1: capture MUJ email and request OTP. */
export function ForgotPasswordEmailForm() {
  const router = useRouter();
  const resetMutation = useResetPasswordMutation();
  const setResetEmail = useResetPasswordStore((s) => s.setEmail);
  const [serverError, setServerError] = useState<{ message: string; requestId?: string } | null>(
    null,
  );

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    mode: "onBlur",
    defaultValues: { email: "" },
  });

  const onSubmit = async (values: Values) => {
    setServerError(null);
    try {
      await resetMutation.mutateAsync({ email: values.email });
      setResetEmail(values.email);
      router.push("/forgot-password/verify");
    } catch (error) {
      if (isApiError(error)) {
        const message =
          error.status === 500
            ? "Something went wrong, try again."
            : error.status === 503
              ? "We couldn't send the reset email. Try again."
              : error.message;
        setServerError({
          message,
          requestId: error.requestId,
        });
        return;
      }
      setServerError({ message: "Something went wrong, try again." });
    }
  };

  return (
    <motion.div variants={fadeUp} initial="hidden" animate="show" className="space-y-6">
      <Stepper steps={RESET_STEPS} currentStep={0} orientation="horizontal" />

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Reset your password</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Enter the email registered with MUJ ATLANTIC. We&apos;ll send a 7-digit verification code.
        </p>
      </div>

      {serverError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border border-danger/35 bg-danger-soft p-3.5 text-sm text-danger-soft-foreground"
        >
          <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">{serverError.message}</p>
            {serverError.requestId ? (
              <p className="mt-0.5 font-mono text-xs opacity-80">Ref: {serverError.requestId}</p>
            ) : null}
          </div>
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="reset-email">MUJ Email</Label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="reset-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="name.2412345678@muj.manipal.edu"
              aria-invalid={errors.email ? "true" : undefined}
              aria-describedby={errors.email ? "reset-email-error" : undefined}
              className="pl-10"
              {...register("email")}
            />
          </div>
          {errors.email ? (
            <p id="reset-email-error" role="alert" className="text-xs font-medium text-danger">
              {errors.email.message}
            </p>
          ) : null}
        </div>

        <div className="pt-1">
          <Button type="submit" size="lg" loading={resetMutation.isPending} className="w-full">
            Send verification code
          </Button>
        </div>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        Remembered it?{" "}
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Back to login
        </Link>
      </p>
    </motion.div>
  );
}
