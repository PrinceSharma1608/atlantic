"use client";

import { useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AlertCircle, CheckCircle2, Mail } from "lucide-react";
import { motion } from "framer-motion";
import { fadeUp } from "@/components/motion/variants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RESEND_COOLDOWN_SECONDS } from "@/lib/config/constants";
import { useCountdown } from "@/hooks/use-countdown";
import { signupEmailSchema, STAFF_EMAIL_REGEX } from "@/lib/validation/email";
import { isApiError, useSignupMutation } from "@/features/auth/hooks/use-auth";

const signupFormSchema = z.object({
  email: signupEmailSchema,
  name: z.string().trim().max(150).optional(),
});

type SignupFormValues = z.infer<typeof signupFormSchema>;

/** Self-service MUJ student signup form handling 200, 400, 409, and 503 states. */
export function SignupForm() {
  const signup = useSignupMutation();
  const cooldown = useCountdown(0);
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [conflictEmail, setConflictEmail] = useState<string | null>(null);
  const [serverError, setServerError] = useState<{ message: string; requestId?: string } | null>(
    null,
  );

  const [isStaffEmail, setIsStaffEmail] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupFormSchema),
    mode: "onBlur",
    reValidateMode: "onChange",
    defaultValues: { email: "", name: "" },
  });

  const submitSignup = async (email: string, name?: string) => {
    setConflictEmail(null);
    setServerError(null);
    try {
      await signup.mutateAsync({
        email,
        ...(name && name.trim() ? { name: name.trim() } : {}),
      });
      setSentEmail(email);
      cooldown.reset(RESEND_COOLDOWN_SECONDS);
    } catch (error) {
      if (isApiError(error)) {
        if (error.status === 409) {
          setConflictEmail(email);
          return;
        }
        if (error.status === 503) {
          setServerError({
            message: "We couldn't send the email. Try again.",
            requestId: error.requestId,
          });
          return;
        }
        setServerError({
          message: error.message,
          requestId: error.requestId,
        });
        return;
      }
      setServerError({ message: "Unable to complete signup. Please try again." });
    }
  };

  if (sentEmail) {
    return (
      <motion.div variants={fadeUp} initial="hidden" animate="show" className="space-y-5">
        <div className="flex h-12 w-12 items-center justify-center rounded-pill bg-success-soft text-success-soft-foreground">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Check your inbox</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            We sent a temporary password to{" "}
            <span className="font-semibold text-foreground">{sentEmail}</span>. Use it to log in and
            set your own password.
          </p>
        </div>

        {serverError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-sm border border-danger/35 bg-danger-soft p-3 text-xs font-medium text-danger-soft-foreground"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{serverError.message}</span>
          </div>
        ) : null}

        <div className="flex flex-col gap-2.5 pt-1">
          <Button asChild size="lg" className="w-full">
            <Link href="/login">Go to login</Link>
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={cooldown.isActive || signup.isPending}
            loading={signup.isPending}
            onClick={() => submitSignup(sentEmail)}
            className="w-full"
          >
            {cooldown.isActive ? `Resend in ${cooldown.seconds}s` : "Resend password email"}
          </Button>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div variants={fadeUp} initial="hidden" animate="show" className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Get your MUJ ATLANTIC password</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Enter your official MUJ student email. We&apos;ll email you a temporary password to get
          started.
        </p>
      </div>

      {conflictEmail ? (
        <div
          role="alert"
          className="space-y-3 rounded-md border border-warning/40 bg-warning-soft p-4 text-sm text-warning-soft-foreground"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">This email is already registered</p>
              <p className="mt-0.5 text-xs opacity-90">
                {conflictEmail} already has an account on MUJ ATLANTIC.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link href="/login">Log in</Link>
            </Button>
            <Button asChild size="sm" variant="secondary">
              <Link href="/forgot-password">Reset password</Link>
            </Button>
          </div>
        </div>
      ) : null}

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

      <form
        onSubmit={handleSubmit((vals) => submitSignup(vals.email, vals.name))}
        className="space-y-4"
        noValidate
      >
        <div className="space-y-1.5">
          <Label htmlFor="signup-email">MUJ Email (Student or Staff)</Label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="signup-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="name.2412345678@muj.manipal.edu"
              aria-invalid={errors.email ? "true" : undefined}
              aria-describedby={errors.email ? "signup-email-error" : "signup-email-hint"}
              className="pl-10"
              {...register("email", {
                onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                  setIsStaffEmail(STAFF_EMAIL_REGEX.test(e.target.value.trim()));
                },
              })}
            />
          </div>
          {isStaffEmail ? (
            <div className="mt-3 space-y-1.5">
              <Label htmlFor="signup-name">Full name (optional for staff)</Label>
              <Input
                id="signup-name"
                type="text"
                placeholder="e.g. Dr. Priya Sharma"
                {...register("name")}
              />
            </div>
          ) : null}
          <p id="signup-email-hint" className="text-xs text-muted-foreground">
            Students: <span className="font-mono">name.24XXXXXXXX@muj.manipal.edu</span> · Staff:{" "}
            <span className="font-mono">name@jaipur.manipal.edu</span>
          </p>
          {errors.email ? (
            <p id="signup-email-error" role="alert" className="text-xs font-medium text-danger">
              {errors.email.message}
            </p>
          ) : null}
        </div>

        <div className="pt-1">
          <Button type="submit" size="lg" loading={signup.isPending} className="w-full">
            Send password to my email
          </Button>
        </div>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        Already have a password?{" "}
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Log in
        </Link>
      </p>
    </motion.div>
  );
}
