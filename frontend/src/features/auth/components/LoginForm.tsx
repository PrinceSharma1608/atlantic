"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AlertCircle, Clock, Mail } from "lucide-react";
import { motion } from "framer-motion";
import { fadeUp } from "@/components/motion/variants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordField } from "@/components/ui/PasswordField";
import { useCountdown } from "@/hooks/use-countdown";
import { resolvePostLoginRoute } from "@/lib/auth/guards";
import { loginEmailSchema } from "@/lib/validation/email";
import { isApiError, useLoginMutation } from "@/features/auth/hooks/use-auth";

const loginSchema = z.object({
  email: loginEmailSchema,
  password: z.string().min(1, "Enter your password"),
});

type LoginValues = z.infer<typeof loginSchema>;

/** Login form with generic auth errors, 429 rate-limit countdown, and safe post-login routing. */
export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const login = useLoginMutation();
  const lockCountdown = useCountdown(0);
  const [authError, setAuthError] = useState<{ message: string; requestId?: string } | null>(null);

  const expiredReason = searchParams.get("reason") === "expired";
  const nextParam = searchParams.get("next");

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    mode: "onBlur",
    reValidateMode: "onChange",
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (values: LoginValues) => {
    setAuthError(null);
    try {
      const result = await login.mutateAsync(values);
      if (result.passwordChangeRequired) {
        router.replace("/change-password");
        router.refresh();
        return;
      }
      if (result.roleSelectionRequired) {
        router.replace("/select-role");
        router.refresh();
        return;
      }
      if (result.user) {
        const target = resolvePostLoginRoute(result.user, nextParam);
        router.replace(target);
        router.refresh();
      }
    } catch (error) {
      if (isApiError(error)) {
        if (error.status === 429) {
          const waitSeconds = error.retryAfterSeconds ?? 30;
          lockCountdown.reset(waitSeconds);
          setAuthError({
            message: `Too many attempts. Try again in ${waitSeconds} seconds.`,
            requestId: error.requestId,
          });
          return;
        }
        if (error.status === 400 || error.status === 401) {
          setAuthError({ message: "Invalid email or password" });
          return;
        }
        setAuthError({ message: error.message, requestId: error.requestId });
        return;
      }
      setAuthError({ message: "Could not reach the server. Please try again." });
    }
  };

  return (
    <motion.div variants={fadeUp} initial="hidden" animate="show" className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Log in to MUJ ATLANTIC</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Access placement drives, applications, and announcements.
        </p>
      </div>

      {expiredReason && !authError ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-md border border-warning/40 bg-warning-soft p-3.5 text-sm text-warning-soft-foreground"
        >
          <Clock className="mt-0.5 h-4.5 w-4.5 shrink-0" aria-hidden="true" />
          <span>Your session expired. Please log in again.</span>
        </div>
      ) : null}

      {authError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border border-danger/35 bg-danger-soft p-3.5 text-sm text-danger-soft-foreground"
        >
          <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">
              {lockCountdown.isActive
                ? `Too many attempts. Try again in ${lockCountdown.seconds}s.`
                : authError.message}
            </p>
            {authError.requestId ? (
              <p className="mt-0.5 font-mono text-xs opacity-80">Ref: {authError.requestId}</p>
            ) : null}
          </div>
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="login-email">Email</Label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="login-email"
              type="email"
              inputMode="email"
              autoComplete="username"
              placeholder="name.2412345678@muj.manipal.edu or @jaipur.manipal.edu"
              aria-invalid={errors.email ? "true" : undefined}
              aria-describedby={errors.email ? "login-email-error" : undefined}
              className="pl-10"
              {...register("email")}
            />
          </div>
          {errors.email ? (
            <p id="login-email-error" role="alert" className="text-xs font-medium text-danger">
              {errors.email.message}
            </p>
          ) : null}
        </div>

        <PasswordField
          id="login-password"
          label="Password"
          autoComplete="current-password"
          placeholder="Enter your password"
          error={errors.password?.message}
          rightLabelSlot={
            <Link
              href="/forgot-password"
              className="text-xs font-semibold text-primary hover:underline"
            >
              Forgot password?
            </Link>
          }
          {...register("password")}
        />

        <div className="pt-1">
          <Button
            type="submit"
            size="lg"
            loading={login.isPending}
            disabled={lockCountdown.isActive}
            className="w-full"
          >
            {lockCountdown.isActive ? `Try again in ${lockCountdown.seconds}s` : "Log in"}
          </Button>
        </div>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        New here?{" "}
        <Link href="/signup" className="font-semibold text-primary hover:underline">
          Get your password
        </Link>
      </p>
    </motion.div>
  );
}
