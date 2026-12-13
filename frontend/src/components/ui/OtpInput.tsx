"use client";

import * as React from "react";
import { OTP_LENGTH } from "@/lib/config/constants";
import { cn } from "@/lib/utils/cn";

export interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  disabled?: boolean;
  error?: string;
  id?: string;
}

/** Six-box numeric OTP input supporting mobile keypad, autoComplete, and paste. */
export function OtpInput({
  value,
  onChange,
  length = OTP_LENGTH,
  disabled = false,
  error,
  id = "otp-input",
}: OtpInputProps) {
  const inputRefs = React.useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, idx) => value[idx] ?? "");

  const focusBox = (idx: number) => {
    const clamped = Math.max(0, Math.min(length - 1, idx));
    inputRefs.current[clamped]?.focus();
    inputRefs.current[clamped]?.select();
  };

  const handleChange = (idx: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      const next = digits.map((d, i) => (i === idx ? "" : d)).join("");
      onChange(next);
      return;
    }

    if (cleaned.length > 1) {
      const merged = cleaned.slice(0, length);
      onChange(merged);
      focusBox(Math.min(merged.length, length - 1));
      return;
    }

    const nextDigits = [...digits];
    nextDigits[idx] = cleaned;
    onChange(nextDigits.join(""));
    if (idx < length - 1) {
      focusBox(idx + 1);
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[idx] && idx > 0) {
      e.preventDefault();
      const nextDigits = [...digits];
      nextDigits[idx - 1] = "";
      onChange(nextDigits.join(""));
      focusBox(idx - 1);
    } else if (e.key === "ArrowLeft" && idx > 0) {
      e.preventDefault();
      focusBox(idx - 1);
    } else if (e.key === "ArrowRight" && idx < length - 1) {
      e.preventDefault();
      focusBox(idx + 1);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    focusBox(Math.min(pasted.length, length - 1));
  };

  return (
    <div className="space-y-2">
      <div
        className="flex items-center justify-between gap-1.5 sm:gap-2"
        role="group"
        aria-label={`${length}-digit verification code`}
      >
        {digits.map((digit, idx) => (
          <input
            key={idx}
            ref={(el) => {
              inputRefs.current[idx] = el;
            }}
            id={idx === 0 ? id : `${id}-${idx}`}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={idx === 0 ? "one-time-code" : "off"}
            maxLength={length}
            disabled={disabled}
            value={digit}
            aria-label={`Digit ${idx + 1} of ${length}`}
            aria-invalid={error ? "true" : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(e) => handleChange(idx, e.target.value)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            onPaste={handlePaste}
            className={cn(
              "h-12 w-11 rounded-sm border border-border bg-surface text-center text-lg font-bold text-foreground tabular-nums transition-colors sm:h-13 sm:w-12",
              "focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
              "disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-60",
              error ? "border-danger" : "",
            )}
          />
        ))}
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
