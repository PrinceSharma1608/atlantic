"use client";

import { useEffect } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { toast } from "@/components/feedback/toaster";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveDialog } from "@/components/ui/ResponsiveDialog";
import { useSupportRequestMutation } from "@/features/profile/hooks/use-profile";
import { isApiError } from "@/lib/api/errors";
import { supportRequestSchema } from "@/lib/validation/schemas";

type SupportValues = z.infer<typeof supportRequestSchema>;

export interface CorrectionRequestDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fieldLabel?: string;
}

/** Modal / bottom-sheet pre-filled to request an academic record correction from the Placement Cell. */
export function CorrectionRequestDialog({
  open,
  onOpenChange,
  fieldLabel = "Academic performance",
}: CorrectionRequestDialogProps) {
  const submitRequest = useSupportRequestMutation();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SupportValues>({
    resolver: zodResolver(supportRequestSchema),
    defaultValues: {
      category: "academic_correction",
      subject: `Correction request: ${fieldLabel}`,
      message: "",
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        category: "academic_correction",
        subject: `Correction request: ${fieldLabel}`,
        message: "",
      });
    }
  }, [open, fieldLabel, reset]);

  const onSubmit = async (values: SupportValues) => {
    try {
      await submitRequest.mutateAsync(values);
      toast.success(
        "Correction request sent",
        "The Placement Cell will review and update your record if needed.",
      );
      onOpenChange(false);
    } catch (error) {
      toast.error("Could not submit request", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Request academic correction"
      description="Academic records are synced directly from university exam data. Describe what needs review."
      footer={
        <>
          <Button type="button" variant="ghost" asChild>
            <Link
              href={`/help?category=academic_correction&subject=${encodeURIComponent(
                `Correction request: ${fieldLabel}`
              )}`}
              onClick={() => onOpenChange(false)}
            >
              Open in Help center
            </Link>
          </Button>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="correction-request-form"
            loading={submitRequest.isPending}
          >
            Submit request
          </Button>
        </>
      }
    >
      <form
        id="correction-request-form"
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-4"
        noValidate
      >
        <div className="space-y-1.5">
          <Label htmlFor="corr-subject">Subject</Label>
          <Input
            id="corr-subject"
            aria-invalid={errors.subject ? "true" : undefined}
            {...register("subject")}
          />
          {errors.subject ? (
            <p role="alert" className="text-xs font-medium text-danger">
              {errors.subject.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="corr-message">Details &amp; expected value</Label>
          <textarea
            id="corr-message"
            rows={4}
            placeholder="Mention semester, official grade sheet value, and currently displayed value..."
            aria-invalid={errors.message ? "true" : undefined}
            className="w-full rounded-sm border border-border bg-surface px-3.5 py-2.5 text-[15px] text-foreground placeholder:text-muted-foreground/75 focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            {...register("message")}
          />
          {errors.message ? (
            <p role="alert" className="text-xs font-medium text-danger">
              {errors.message.message}
            </p>
          ) : null}
        </div>
      </form>
    </ResponsiveDialog>
  );
}
