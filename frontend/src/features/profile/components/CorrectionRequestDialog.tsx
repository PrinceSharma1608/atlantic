"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "@/components/feedback/toaster";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveDialog } from "@/components/ui/ResponsiveDialog";
import { Textarea } from "@/components/ui/textarea";
import {
  buildCorrectionPayload,
  useCreateCorrectionRequestMutation,
} from "@/features/corrections/hooks/use-corrections";
import { isApiError } from "@/lib/api/errors";

export interface CorrectionRequestDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fieldLabel?: string;
}

/** Modal / bottom-sheet pre-filled to submit a biodata correction request to the Placement Cell. */
export function CorrectionRequestDialog({
  open,
  onOpenChange,
  fieldLabel = "Academic performance",
}: CorrectionRequestDialogProps) {
  const submitRequest = useCreateCorrectionRequestMutation();
  const [proposedValue, setProposedValue] = useState("");
  const [reasonDraft, setReasonDraft] = useState<string | null>(null);
  const reason = reasonDraft ?? `Correction requested for ${fieldLabel}: `;

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setProposedValue("");
      setReasonDraft(null);
    }
    onOpenChange(nextOpen);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim() || !proposedValue.trim()) {
      toast.error("Enter both the proposed value and reason.");
      return;
    }
    try {
      const payload = buildCorrectionPayload({
        reason,
        fieldKey: "sgpa",
        proposedValue,
        semester: 1,
      });
      await submitRequest.mutateAsync(payload);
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
      onOpenChange={handleOpenChange}
      title="Request academic correction"
      description="Academic records are verified by the Placement Cell. Propose the corrected value and reason."
      footer={
        <>
          <Button type="button" variant="ghost" asChild>
            <Link href="/corrections" onClick={() => onOpenChange(false)}>
              Open Corrections page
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
      <form id="correction-request-form" onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="cr-dlg-value">Proposed value ({fieldLabel})</Label>
          <Input
            id="cr-dlg-value"
            value={proposedValue}
            onChange={(e) => setProposedValue(e.target.value)}
            placeholder="e.g. 8.95"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cr-dlg-reason">Reason</Label>
          <Textarea
            id="cr-dlg-reason"
            rows={3}
            value={reason}
            onChange={(e) => setReasonDraft(e.target.value)}
          />
        </div>
      </form>
    </ResponsiveDialog>
  );
}
