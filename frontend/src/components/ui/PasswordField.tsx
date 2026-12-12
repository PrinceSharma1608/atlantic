"use client";

import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input, type InputProps } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils/cn";

export interface PasswordFieldProps extends Omit<InputProps, "type"> {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  rightLabelSlot?: React.ReactNode;
  showStrength?: boolean;
}

function evaluateStrength(value: string): { score: number; label: string; colorClass: string } {
  let score = 0;
  if (value.length >= 10) score += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value) || value.length >= 14) score += 1;

  if (score <= 1) return { score: 1, label: "Weak", colorClass: "bg-danger" };
  if (score === 2) return { score: 2, label: "Fair", colorClass: "bg-warning" };
  if (score === 3) return { score: 3, label: "Good", colorClass: "bg-info" };
  return { score: 4, label: "Strong", colorClass: "bg-success" };
}

/** Accessible password input with show/hide toggle and optional live strength meter. */
export const PasswordField = React.forwardRef<HTMLInputElement, PasswordFieldProps>(
  (
    {
      id,
      label,
      error,
      hint,
      rightLabelSlot,
      showStrength = false,
      value,
      className,
      ...props
    },
    ref,
  ) => {
    const [visible, setVisible] = React.useState(false);
    const strValue = typeof value === "string" ? value : "";
    const strength = showStrength && strValue.length > 0 ? evaluateStrength(strValue) : null;
    const describedByIds = [hint ? `${id}-hint` : null, error ? `${id}-error` : null]
      .filter(Boolean)
      .join(" ");

    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={id}>{label}</Label>
          {rightLabelSlot}
        </div>

        <div className="relative">
          <Input
            ref={ref}
            id={id}
            type={visible ? "text" : "password"}
            value={value}
            aria-invalid={error ? "true" : undefined}
            aria-describedby={describedByIds || undefined}
            className={cn("pr-12", className)}
            {...props}
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Hide password" : "Show password"}
            aria-pressed={visible}
            className="absolute top-1/2 right-1 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            {visible ? (
              <EyeOff className="h-4.5 w-4.5" aria-hidden="true" />
            ) : (
              <Eye className="h-4.5 w-4.5" aria-hidden="true" />
            )}
          </button>
        </div>

        {strength ? (
          <div className="space-y-1 pt-0.5" aria-live="polite">
            <div className="grid grid-cols-4 gap-1">
              {[1, 2, 3, 4].map((step) => (
                <span
                  key={step}
                  className={cn(
                    "h-1.5 rounded-pill transition-colors",
                    step <= strength.score ? strength.colorClass : "bg-surface-muted",
                  )}
                />
              ))}
            </div>
            <p className="text-xs text-muted-foreground">Strength: {strength.label}</p>
          </div>
        ) : null}

        {hint ? (
          <p id={`${id}-hint`} className="text-xs text-muted-foreground">
            {hint}
          </p>
        ) : null}

        {error ? (
          <p id={`${id}-error`} role="alert" className="text-xs font-medium text-danger">
            {error}
          </p>
        ) : null}
      </div>
    );
  },
);
PasswordField.displayName = "PasswordField";
