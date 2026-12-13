"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Clock } from "lucide-react";
import { motion } from "framer-motion";
import { fadeUp } from "@/components/motion/variants";
import { toast } from "@/components/feedback/toaster";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { OtpInput } from "@/components/ui/OtpInput";
import { Stepper } from "@/components/ui/Stepper";
import { useCountdown } from "@/hooks/use-countdown";
import { OTP_LENGTH, OTP_MAX_ATTEMPTS, OTP_TTL_SECONDS, RESEND_COOLDOWN_SECONDS } from "@/lib/config/constants";
import { formatCountdown } from "@/lib/utils/date";
import { otpSchema } from "@/lib/validation/password";
import {
  isApiError,
  useResetPasswordMutation,
  useValidateOtpMutation,
} from "@/features/auth/hooks/use-auth";
import { useResetPasswordStore } from "@/features/auth/stores/reset-password-store";

const RESET_STEPS = [
  { id: "email", title: "Email" },
  { id: "verify", title: "Verify OTP" },
  { id: "new", title: "New password" },
];

/** Forgot-password Step 2: 6-digit OTP verification with 5:00 expiry countdown. */
export function ForgotPasswordVerifyForm() {
  const router = useRouter();
  const email = useResetPasswordStore((s) => s.email);
  const expiresAtMs = useResetPasswordStore((s) => s.expiresAtMs);
  const setStoredOtp = useResetPasswordStore((s) => s.setOtp);
  const refreshExpiry = useResetPasswordStore((s) => s.refreshExpiry);

  const validateOtp = useValidateOtpMutation();
  const resendOtp = useResetPasswordMutation();

  const expiryTimer = useCountdown(OTP_TTL_SECONDS);
  const resendCooldown = useCountdown(RESEND_COOLDOWN_SECONDS);

  useEffect(() => {
    if (expiresAtMs > 0) {
      expiryTimer.reset(Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expiresAtMs]);

  const [otp, setOtp] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!email) {
      router.replace("/forgot-password");
    }
  }, [email, router]);

  if (!email) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = otpSchema.safeParse(otp);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Enter the 7-digit code");
      return;
    }

    if (!expiryTimer.isActive) {
      setErrorMsg("This code has expired. Request a new code below.");
      return;
    }

    try {
      await validateOtp.mutateAsync({ email, otp });
      setStoredOtp(otp);
      router.push("/forgot-password/new");
    } catch (error) {
      if (isApiError(error)) {
        setErrorMsg(error.message);
        return;
      }
      setErrorMsg("Could not verify code. Please try again.");
    }
  };

  const handleResend = async () => {
    setErrorMsg(null);
    try {
      await resendOtp.mutateAsync({ email });
      refreshExpiry();
      expiryTimer.reset(OTP_TTL_SECONDS);
      resendCooldown.reset(RESEND_COOLDOWN_SECONDS);
      setOtp("");
      toast.info("New code sent", "Check your MUJ inbox for the fresh 7-digit code.");
    } catch (error) {
      setErrorMsg(
        isApiError(error) && error.status !== 500
          ? error.message
          : "Something went wrong, try again.",
      );
    }
  };

  return (
    <motion.div variants={fadeUp} initial="hidden" animate="show" className="space-y-6">
      <Stepper steps={RESET_STEPS} currentStep={1} orientation="horizontal" />

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Enter verification code</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Enter the 7-digit code sent to{" "}
          <span className="font-semibold text-foreground">{email}</span>. You have{" "}
          {OTP_MAX_ATTEMPTS} attempts.
        </p>
      </div>

      <div className="flex items-center justify-between rounded-sm border border-border bg-surface-muted/60 px-3.5 py-2.5 text-xs">
        <span className="flex items-center gap-1.5 font-medium text-muted-foreground">
          <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>{expiryTimer.isActive ? "Code expires in" : "Code expired"}</span>
        </span>
        <span className="font-mono text-sm font-bold text-foreground tabular-nums">
          {formatCountdown(expiryTimer.seconds)}
        </span>
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border border-danger/35 bg-danger-soft p-3 text-xs font-medium text-danger-soft-foreground"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <div className="space-y-2">
          <Label htmlFor="reset-otp">7-digit code</Label>
          <OtpInput
            id="reset-otp"
            value={otp}
            onChange={(next) => {
              setOtp(next);
              if (errorMsg) setErrorMsg(null);
            }}
            disabled={validateOtp.isPending}
          />
        </div>

        <div className="space-y-2.5">
          <Button
            type="submit"
            size="lg"
            loading={validateOtp.isPending}
            disabled={otp.length < OTP_LENGTH || !expiryTimer.isActive}
            className="w-full"
          >
            Verify code
          </Button>
          <Button
            type="button"
            variant="secondary"
            loading={resendOtp.isPending}
            disabled={resendCooldown.isActive && expiryTimer.isActive}
            onClick={handleResend}
            className="w-full"
          >
            {resendCooldown.isActive && expiryTimer.isActive
              ? `Resend code in ${resendCooldown.seconds}s`
              : "Resend code"}
          </Button>
        </div>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        Wrong email?{" "}
        <Link href="/forgot-password" className="font-semibold text-primary hover:underline">
          Start over
        </Link>
      </p>
    </motion.div>
  );
}
