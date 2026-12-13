"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, FileText, Star } from "lucide-react";
import { toast } from "@/components/feedback/toaster";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveDialog } from "@/components/ui/ResponsiveDialog";
import { useApplyJobMutation } from "@/features/jobs/hooks/use-jobs";
import { useResumesQuery } from "@/features/profile/hooks/use-profile";
import { isApiError } from "@/lib/api/errors";
import { formatFileSize } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import type { JobDetail } from "@/types/domain";

export interface ApplyDialogProps {
  job: JobDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function ApplyDialogForm({
  job,
  onClose,
}: {
  job: JobDetail;
  onClose: () => void;
}) {
  const resumes = useResumesQuery();
  const applyMutation = useApplyJobMutation(job.id);

  // Generated once per dialog open so retries or double clicks reuse the same key.
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [selectedResumeId, setSelectedResumeId] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<number, string>>(() => {
    const defaults: Record<number, string> = {};
    for (const q of job.questions) {
      defaults[q.id] = q.type === "select" ? (q.options?.[0] ?? "") : "";
    }
    return defaults;
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const submitLockRef = useRef(false);

  const resumeList = resumes.data ?? [];
  const defaultResumeId =
    (resumeList.find((r) => r.isPrimary) ?? resumeList[0])?.id ?? null;
  const activeResumeId = selectedResumeId ?? defaultResumeId;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || applyMutation.isPending || submitted) return;

    if (!activeResumeId) {
      setFormError("Please select a resume before applying.");
      return;
    }

    for (const q of job.questions) {
      if (q.required && !(answers[q.id] ?? "").trim()) {
        setFormError(`Please answer: ${q.label}`);
        return;
      }
    }

    setFormError(null);
    submitLockRef.current = true;
    try {
      await applyMutation.mutateAsync({
        resumeId: activeResumeId,
        answers: job.questions.map((q) => ({
          questionId: q.id,
          value: answers[q.id] ?? "",
        })),
        idempotencyKey,
      });
      setSubmitted(true);
      toast.success("Application submitted", `${job.company.name} · ${job.title}`);
    } catch (error) {
      submitLockRef.current = false;
      if (isApiError(error)) {
        setFormError(error.message);
        return;
      }
      setFormError("Could not submit application. Please try again.");
    }
  };

  if (submitted) {
    return (
      <div className="space-y-5">
        <div className="flex flex-col items-center py-4 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-pill bg-success-soft text-success-soft-foreground">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="text-base font-semibold text-foreground">Application submitted</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            You can track test dates and interview rounds in Applications.
          </p>
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose}>
            Done
          </Button>
          <Button asChild onClick={onClose}>
            <Link href="/applications">View applications</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form id="apply-drive-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
      {formError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-sm border border-danger/35 bg-danger-soft p-3 text-xs font-medium text-danger-soft-foreground"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      ) : null}

      <div className="space-y-2">
        <Label>Choose resume</Label>
        {resumeList.length === 0 ? (
          <div className="rounded-sm border border-warning/35 bg-warning-soft p-3 text-xs text-warning-soft-foreground">
            <p className="font-semibold">No resume uploaded yet</p>
            <p className="mt-1">Upload a PDF resume in your profile to apply.</p>
            <Button asChild size="sm" className="mt-2">
              <Link href="/profile#resumes">Upload resume</Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-2" role="radiogroup" aria-label="Select resume">
            {resumeList.map((res) => {
              const checked = activeResumeId === res.id;
              return (
                <label
                  key={res.id}
                  className={cn(
                    "flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-sm border p-3 transition-colors",
                    checked ? "border-primary bg-primary-soft/30" : "border-border bg-surface",
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <input
                      type="radio"
                      name="resume_id"
                      checked={checked}
                      onChange={() => setSelectedResumeId(res.id)}
                      className="h-4 w-4 accent-primary"
                    />
                    <FileText className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{res.name}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {formatFileSize(res.sizeBytes)}
                      </p>
                    </div>
                  </div>
                  {res.isPrimary ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-pill bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary-soft-foreground">
                      <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                      <span>Primary</span>
                    </span>
                  ) : null}
                </label>
              );
            })}
          </div>
        )}
      </div>

      {job.questions.length > 0 ? (
        <div className="space-y-3">
          <p className="text-sm font-semibold text-foreground">Application questions</p>
          {job.questions.map((q) => {
            const inputId = `apply-q-${q.id}`;
            const val = answers[q.id] ?? "";
            return (
              <div key={q.id} className="space-y-1.5">
                <Label htmlFor={inputId}>
                  {q.label}
                  {q.required ? <span className="ml-1 text-danger">*</span> : null}
                </Label>
                {q.type === "select" && q.options ? (
                  <select
                    id={inputId}
                    value={val}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    className="flex min-h-11 w-full rounded-sm border border-border bg-surface px-3.5 py-2 text-sm text-foreground"
                  >
                    {q.options.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : q.type === "textarea" ? (
                  <textarea
                    id={inputId}
                    rows={3}
                    value={val}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    className="w-full rounded-sm border border-border bg-surface px-3.5 py-2 text-sm text-foreground"
                  />
                ) : (
                  <Input
                    id={inputId}
                    value={val}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                  />
                )}
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          loading={applyMutation.isPending}
          disabled={resumeList.length === 0 || applyMutation.isPending}
        >
          Confirm &amp; apply
        </Button>
      </div>
    </form>
  );
}

/** Idempotent drive application modal / bottom sheet with resume picker and custom questions. */
export function ApplyDialog({ job, open, onOpenChange }: ApplyDialogProps) {
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Apply to ${job.company.name}`}
      description={job.title}
    >
      {open ? <ApplyDialogForm key={job.id} job={job} onClose={() => onOpenChange(false)} /> : null}
    </ResponsiveDialog>
  );
}
