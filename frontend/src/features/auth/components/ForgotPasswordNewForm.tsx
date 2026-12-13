"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { AlertCircle } from "lucide-react";
import { motion } from "framer-motion";
import { fadeUp } from "@/components/motion/variants";
import { toast } from "@/components/feedback/toaster";
import { Button } from "@/components/ui/button";
import { PasswordField } from "@/components/ui/PasswordField";
import { Stepper } from "@/components/ui/Stepper";
import { passwordSchema } from "@/lib/validation/password";
import { isApiError, useNewPasswordMutation } from "@/features/auth/hooks/use-auth";
import { useResetPasswordStore } from "@/features/auth/stores/reset-password-store";

const RESET_STEPS = [
  { id: "email", title: "Email" },
  { id: "verify", title: "Verify OTP" },
  { id: "new", title: "New password" },
];

const newPasswordSchema = z
  .object({
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

type Values = z.infer<typeof newPasswordSchema>;

/** Forgot-password Step 3: set new password using in-memory email + OTP, then clear memory. */
export function ForgotPasswordNewForm() {
  const router = useRouter();
  const email = useResetPasswordStore((s) => s.email);
  const otp = useResetPasswordStore((s) => s.otp);
  const clearReset = useResetPasswordStore((s) => s.clear);
  const newPwMutation = useNewPasswordMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    if (!completed && (!email || !otp)) {
      router.replace("/forgot-password");
    }
  }, [completed, email, otp, router]);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(newPasswordSchema),
    mode: "onBlur",
    reValidateMode: "onChange",
    defaultValues: { newPassword: "", confirmPassword: "" },
  });

  const newPasswordValue = useWatch({ control, name: "newPassword" });

  if (!completed && (!email || !otp)) {
    return null;
  }

  const onSubmit = async (values: Values) => {
    setServerError(null);
    try {
      await newPwMutation.mutateAsync({
        email,
        otp,
        newPassword: values.newPassword,
      });
      setCompleted(true);
      clearReset();
      toast.success("Password updated", "You can now log in with your new password.");
      router.replace("/login");
    } catch (error) {
      setServerError(
        isApiError(error) && error.status !== 500
          ? error.message
          : "Something went wrong, try again.",
      );
    }
  };

  return (
    <motion.div variants={fadeUp} initial="hidden" animate="show" className="space-y-6">
      <Stepper steps={RESET_STEPS} currentStep={2} orientation="horizontal" />

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Create a new password</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Choose a strong password you don&apos;t use elsewhere.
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
          id="reset-new-password"
          label="New password"
          autoComplete="new-password"
          showStrength
          value={newPasswordValue}
          hint="At least 10 characters with uppercase, lowercase, and a number."
          error={errors.newPassword?.message}
          {...register("newPassword")}
        />

        <PasswordField
          id="reset-confirm-password"
          label="Confirm password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register("confirmPassword")}
        />

        <div className="pt-1">
          <Button type="submit" size="lg" loading={newPwMutation.isPending} className="w-full">
            Save new password
          </Button>
        </div>
      </form>
    </motion.div>
  );
}
