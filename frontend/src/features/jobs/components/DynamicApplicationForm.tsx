"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, Info, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils/cn";
import type { ApplicationFieldConfig } from "@/types/domain";

export interface DynamicApplicationFormProps {
  fields: ApplicationFieldConfig[];
  canApply: boolean;
  alreadyApplied?: boolean;
  applicationStatus?: string | null;
  submitting?: boolean;
  serverError?: string | null;
  submitLabel?: string;
  onSubmitAnswers: (answers: Record<string, unknown>) => Promise<void> | void;
}

type DraftValue = string | boolean | string[];

function initFieldValue(field: ApplicationFieldConfig): DraftValue {
  if (field.type === "checkbox" || field.type === "boolean") {
    return field.value === true;
  }
  if (field.type === "multiselect") {
    return Array.isArray(field.value) ? field.value.map(String) : [];
  }
  if (field.value === null || field.value === undefined) return "";
  return String(field.value);
}

function buildInitialDrafts(fields: ApplicationFieldConfig[]): Record<string, DraftValue> {
  const initial: Record<string, DraftValue> = {};
  for (const field of fields) {
    initial[field.id] = initFieldValue(field);
  }
  return initial;
}

/**
 * Dynamic application form renderer supporting all 12 Sprint 03 field types.
 * Readonly biodata fields stay locked (even for 0/false) and are omitted from submitted answers.
 */
export function DynamicApplicationForm({
  fields,
  canApply,
  alreadyApplied = false,
  applicationStatus,
  submitting = false,
  serverError,
  submitLabel = "Submit application",
  onSubmitAnswers,
}: DynamicApplicationFormProps) {
  const [drafts, setDrafts] = useState<Record<string, DraftValue>>(() =>
    buildInitialDrafts(fields),
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const updateField = (id: string, val: DraftValue) => {
    setDrafts((prev) => ({ ...prev, [id]: val }));
    setFieldErrors((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canApply || submitting) return;

    const errors: Record<string, string> = {};
    const answers: Record<string, unknown> = {};

    for (const field of fields) {
      if (field.readonly) continue;
      const raw = drafts[field.id];
      const fType = field.type ?? "text";

      if (fType === "checkbox" || fType === "boolean") {
        const boolVal = Boolean(raw);
        if (field.required && !boolVal) {
          errors[field.id] = `${field.label} is required`;
          continue;
        }
        answers[field.id] = boolVal;
        continue;
      }

      if (fType === "multiselect") {
        const arr = Array.isArray(raw) ? raw : [];
        if (field.required && arr.length === 0) {
          errors[field.id] = `Select at least one option for ${field.label}`;
          continue;
        }
        answers[field.id] = arr;
        continue;
      }

      const strVal = typeof raw === "string" ? raw.trim() : "";
      if (field.required && !strVal) {
        errors[field.id] = `${field.label} is required`;
        continue;
      }
      if (!strVal) {
        continue;
      }

      if (fType === "number") {
        const num = Number(strVal);
        if (!Number.isFinite(num)) {
          errors[field.id] = `${field.label} must be a valid number`;
          continue;
        }
        answers[field.id] = num;
      } else if (fType === "email") {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(strVal)) {
          errors[field.id] = "Enter a valid email address";
          continue;
        }
        answers[field.id] = strVal;
      } else if (fType === "url") {
        try {
          const parsed = new URL(strVal);
          if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
            errors[field.id] = "URL must start with http:// or https://";
            continue;
          }
          answers[field.id] = strVal;
        } catch {
          errors[field.id] = "Enter a valid URL (https://...)";
          continue;
        }
      } else {
        answers[field.id] = strVal;
      }
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    await onSubmitAnswers(answers);
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5" noValidate>
      <div className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3 text-xs text-[var(--fg-muted)]">
        <Info className="mt-0.5 size-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
        <span>
          Authoritative biodata values already on file are locked and take priority over any
          submitted edits. Missing fields filled here apply only to this application.
        </span>
      </div>

      {alreadyApplied ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--success)]/35 bg-[var(--success-soft)] p-3 text-sm font-medium text-[var(--success-soft-foreground)]"
        >
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          <span>
            You have already applied to this drive
            {applicationStatus ? ` · Status: ${applicationStatus}` : ""}.
          </span>
        </div>
      ) : null}

      {serverError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--danger)]/35 bg-[var(--danger-soft)] p-3 text-xs font-medium text-[var(--danger-soft-foreground)]"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      ) : null}

      <div className="space-y-4">
        {fields.map((field) => {
          const fType = field.type ?? "text";
          const isLocked = Boolean(field.readonly) || !canApply;
          const inputId = `apply-field-${field.id}`;
          const val = drafts[field.id];
          const err = fieldErrors[field.id];

          return (
            <div key={field.id} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor={inputId}>
                  {field.label}
                  {field.required ? <span className="ml-1 text-[var(--danger)]">*</span> : null}
                </Label>
                {field.readonly ? (
                  <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] bg-[var(--surface-muted)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--fg-muted)]">
                    <Lock className="size-3" aria-hidden="true" />
                    {field.source === "biodata" ? "Biodata locked" : "Locked"}
                  </span>
                ) : null}
              </div>

              {fType === "textarea" ? (
                <textarea
                  id={inputId}
                  rows={3}
                  disabled={isLocked}
                  value={typeof val === "string" ? val : ""}
                  onChange={(e) => updateField(field.id, e.target.value)}
                  className="w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--fg)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-70"
                />
              ) : fType === "select" ? (
                <select
                  id={inputId}
                  disabled={isLocked}
                  value={typeof val === "string" ? val : ""}
                  onChange={(e) => updateField(field.id, e.target.value)}
                  className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-70"
                >
                  <option value="">Select an option</option>
                  {(field.options ?? []).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : fType === "radio" ? (
                <div role="radiogroup" aria-labelledby={inputId} className="space-y-1.5">
                  {(field.options ?? []).map((opt) => (
                    <label
                      key={opt}
                      className={cn(
                        "flex min-h-10 cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] px-3 py-2 text-sm",
                        isLocked && "cursor-not-allowed opacity-70",
                      )}
                    >
                      <input
                        type="radio"
                        name={inputId}
                        value={opt}
                        disabled={isLocked}
                        checked={val === opt}
                        onChange={() => updateField(field.id, opt)}
                        className="size-4 accent-[var(--accent)]"
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              ) : fType === "multiselect" ? (
                <div className="space-y-1.5">
                  {(field.options ?? []).map((opt) => {
                    const selectedArr = Array.isArray(val) ? val : [];
                    const checked = selectedArr.includes(opt);
                    return (
                      <label
                        key={opt}
                        className={cn(
                          "flex min-h-10 cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] px-3 py-2 text-sm",
                          isLocked && "cursor-not-allowed opacity-70",
                        )}
                      >
                        <input
                          type="checkbox"
                          disabled={isLocked}
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...selectedArr, opt]
                              : selectedArr.filter((item) => item !== opt);
                            updateField(field.id, next);
                          }}
                          className="size-4 accent-[var(--accent)]"
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              ) : fType === "checkbox" || fType === "boolean" ? (
                <label
                  htmlFor={inputId}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--border)] px-3 py-2 text-sm",
                    isLocked && "cursor-not-allowed opacity-70",
                  )}
                >
                  <input
                    id={inputId}
                    type="checkbox"
                    disabled={isLocked}
                    checked={Boolean(val)}
                    onChange={(e) => updateField(field.id, e.target.checked)}
                    className="size-4 accent-[var(--accent)]"
                  />
                  <span>{field.label}</span>
                </label>
              ) : (
                <Input
                  id={inputId}
                  type={
                    fType === "number"
                      ? "number"
                      : fType === "email"
                        ? "email"
                        : fType === "tel"
                          ? "tel"
                          : fType === "url"
                            ? "url"
                            : fType === "date"
                              ? "date"
                              : "text"
                  }
                  step={fType === "number" ? "any" : undefined}
                  disabled={isLocked}
                  value={typeof val === "string" ? val : ""}
                  onChange={(e) => updateField(field.id, e.target.value)}
                />
              )}

              {err ? (
                <p className="text-xs text-[var(--danger)]" role="alert">
                  {err}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      {canApply ? (
        <div className="flex justify-end pt-2">
          <Button type="submit" disabled={submitting} loading={submitting}>
            {submitLabel}
          </Button>
        </div>
      ) : null}
    </form>
  );
}
