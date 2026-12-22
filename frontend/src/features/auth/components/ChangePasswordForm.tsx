"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AlertCircle, CheckCircle2, KeyRound } from "lucide-react";
import { motion } from "framer-motion";
import { fadeUp } from "@/components/motion/variants";
import { Button } from "@/components/ui/button";
import { PasswordField } from "@/components/ui/PasswordField";
import { resolvePostLoginRoute } from "@/lib/auth/guards";
import { passwordSchema } from "@/lib/validation/password";
import {
  getStoredPasswordChallenge,
  isApiError,
  useChangePasswordMutation,
  useSession,
} from "@/features/auth/hooks/use-auth";

const changePasswordSchema = z
  .object({
    currentPassword: z.string().optional(),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

const emptySubscribe = () => () => {};

/** Dual-mode password change: Mode A (first-login challenge token) and Mode B (signed-in current password). */
export function ChangePasswordForm() {
  const router = useRouter();
  const hydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const challenge = hydrated ? getStoredPasswordChallenge() : null;
  const { data: sessionUser, isLoading: sessionLoading } = useSession(hydrated && !challenge);
  const changePassword = useChangePasswordMutation();
  const [formError, setFormError] = useState<{ message: string; requestId?: string } | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const isChallengeMode = Boolean(challenge);
  const isSignedInMode = !isChallengeMode && Boolean(sessionUser);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    mode: "onBlur",
    reValidateMode: "onChange",
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  const onSubmit = async (values: ChangePasswordValues) => {
    setFormError(null);
    setSuccessMessage(null);

    if (!isChallengeMode && !values.currentPassword?.trim()) {
      setError("currentPassword", { message: "Enter your current password" });
      return;
    }

    try {
      const result = isChallengeMode && challenge
        ? await changePassword.mutateAsync({
            passwordChangeToken: challenge.token,
            newPassword: values.newPassword,
          })
        : await changePassword.mutateAsync({
            currentPassword: values.currentPassword ?? "",
            newPassword: values.newPassword,
          });

      if (isChallengeMode && result.roleSelectionRequired) {
        router.replace("/select-role");
        router.refresh();
        return;
      }

      if (isChallengeMode && result.user) {
        const target = resolvePostLoginRoute(result.user);
        router.replace(target);
        router.refresh();
        return;
      }

      setSuccessMessage(result.message || "Password updated successfully.");
      if (result.user) {
        const fallbackRoute = result.user.role === "tpo" ? "/admin/dashboard" : "/home";
        setTimeout(() => {
          router.replace(fallbackRoute);
          router.refresh();
        }, 800);
      }
    } catch (error) {
      if (isApiError(error)) {
        if (error.fields?.current_password?.[0]) {
          setError("currentPassword", { message: error.fields.current_password[0] });
        }
        if (error.fields?.new_password?.[0]) {
          setError("newPassword", { message: error.fields.new_password[0] });
        }
        setFormError({ message: error.message, requestId: error.requestId });
        return;
      }
      setFormError({ message: "Could not update password. Please try again." });
    }
  };

  if (!hydrated || (!isChallengeMode && sessionLoading)) {
    return (
      <div className="space-y-4">
        <div className="h-7 w-48 animate-pulse rounded bg-muted" />
        <div className="h-28 w-full animate-pulse rounded bg-muted" />
      </div>
    );
  }

  if (!isChallengeMode && !isSignedInMode) {
    return (
      <motion.div variants={fadeUp} initial="hidden" animate="show" className="space-y-5">
        <div className="flex items-start gap-3 rounded-lg border border-border bg-surface-muted p-4">
          <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <div className="space-y-1 text-sm">
            <p className="font-semibold text-foreground">Log in required</p>
            <p className="text-muted-foreground">
              Your first-login challenge has expired or you are not signed in. Please log in to continue.
            </p>
          </div>
        </div>
        <Button asChild className="w-full">
          <Link href="/login">Back to login</Link>
        </Button>
      </motion.div>
    );
  }

  return (
    <motion.div variants={fadeUp} initial="hidden" animate="show" className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {isChallengeMode ? "Set your password" : "Change password"}
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {isChallengeMode
            ? "First-time login requires setting a personal password before accessing MUJ ATLANTIC."
            : "Update your account password. Your active session will refresh automatically."}
        </p>
      </div>

      {formError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border border-danger/40 bg-danger-soft p-3.5 text-sm text-danger-soft-foreground"
        >
          <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <p>{formError.message}</p>
            {formError.requestId ? (
              <p className="text-xs opacity-75">Ref: {formError.requestId}</p>
            ) : null}
          </div>
        </div>
      ) : null}

      {successMessage ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-md border border-success/40 bg-success-soft p-3.5 text-sm text-success-soft-foreground"
        >
          <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {!isChallengeMode ? (
          <PasswordField
            id="current-password"
            label="Current password"
            autoComplete="current-password"
            error={errors.currentPassword?.message}
            {...register("currentPassword")}
          />
        ) : null}

        <PasswordField
          id="new-password"
          label="New password"
          autoComplete="new-password"
          showStrength
          error={errors.newPassword?.message}
          {...register("newPassword")}
        />

        <PasswordField
          id="confirm-password"
          label="Confirm new password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register("confirmPassword")}
        />

        <Button type="submit" className="w-full" disabled={changePassword.isPending}>
          {changePassword.isPending
            ? "Saving password…"
            : isChallengeMode
              ? "Save password & continue"
              : "Update password"}
        </Button>
      </form>

      {!isChallengeMode ? (
        <div className="text-center text-sm">
          <Link
            href={sessionUser?.role === "tpo" ? "/admin/dashboard" : "/home"}
            className="font-medium text-primary hover:underline"
          >
            Back to portal
          </Link>
        </div>
      ) : null}
    </motion.div>
  );
}
