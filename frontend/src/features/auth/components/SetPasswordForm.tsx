"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { AlertCircle, ShieldCheck } from "lucide-react";
import { motion } from "framer-motion";
import { fadeUp } from "@/components/motion/variants";
import { toast } from "@/components/feedback/toaster";
import { Button } from "@/components/ui/button";
import { PasswordField } from "@/components/ui/PasswordField";
import { resolvePostLoginRoute } from "@/lib/auth/guards";
import { passwordSchema } from "@/lib/validation/password";
import {
  isApiError,
  useChangePasswordMutation,
  useSession,
} from "@/features/auth/hooks/use-auth";

const setPasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter the temporary password emailed to you"),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: "Choose a different password from your temporary one",
    path: ["newPassword"],
  });

type Values = z.infer<typeof setPasswordSchema>;

/** First-login forced password change before entering onboarding or student home. */
export function SetPasswordForm() {
  const router = useRouter();
  const { data: user } = useSession();
  const changePassword = useChangePasswordMutation();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(setPasswordSchema),
    mode: "onBlur",
    reValidateMode: "onChange",
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const newPasswordValue = useWatch({ control, name: "newPassword" });

  const onSubmit = async (values: Values) => {
    setServerError(null);
    try {
      await changePassword.mutateAsync({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      toast.success("Password updated", "Let's finish setting up your profile.");
      const target = resolvePostLoginRoute({
        role: user?.role ?? "student",
        mustChangePassword: false,
        onboardingComplete: user?.onboardingComplete ?? false,
      });
      router.replace(target);
      router.refresh();
    } catch (error) {
      setServerError(
        isApiError(error) ? error.message : "Could not update password. Please try again.",
      );
    }
  };

  return (
    <motion.div variants={fadeUp} initial="hidden" animate="show" className="space-y-6">
      <div className="flex h-11 w-11 items-center justify-center rounded-pill bg-primary-soft text-primary-soft-foreground">
        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
      </div>

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Set your own password</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          For security, replace the temporary password we emailed you before continuing.
        </p>
      </div>

      {serverError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border border-danger/35 bg-danger-soft p-3 text-sm text-danger-soft-foreground"
        >
          <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0" aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <PasswordField
          id="first-current-password"
          label="Current password"
          autoComplete="current-password"
          hint="Use the temporary password we emailed you."
          error={errors.currentPassword?.message}
          {...register("currentPassword")}
        />

        <PasswordField
          id="first-new-password"
          label="New password"
          autoComplete="new-password"
          showStrength
          value={newPasswordValue}
          hint="At least 10 characters with uppercase, lowercase, and a number."
          error={errors.newPassword?.message}
          {...register("newPassword")}
        />

        <PasswordField
          id="first-confirm-password"
          label="Confirm new password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register("confirmPassword")}
        />

        <div className="pb-safe pt-2">
          <Button type="submit" size="lg" loading={changePassword.isPending} className="w-full">
            Save password and continue
          </Button>
        </div>
      </form>
    </motion.div>
  );
}
