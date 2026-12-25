"use client";
import { useViewFileMutation } from "@/features/profile/hooks/use-profile";
import { toast } from "@/components/feedback/toaster";

import { useState } from "react";
import { Download, FileText, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { formatDate } from "@/lib/utils/date";
import { formatFileSize } from "@/lib/utils/format";
import type { ResumeFile } from "@/types/domain";

export interface ResumeCardProps {
  resume: ResumeFile;
  busy?: boolean;
  onDelete: (fileId: number) => void;
}

/** Sprint 02 resume card displaying file metadata, file access, and delete confirmation. */
export function ResumeCard({ resume, busy = false, onDelete }: ResumeCardProps) {
  const view = useViewFileMutation();
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent)]">
          <FileText className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-[var(--fg)]">{resume.fileName}</p>
          <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
            {resume.fileSize == null ? "PDF" : formatFileSize(resume.fileSize)} · Uploaded{" "}
            {formatDate(resume.uploadedAt)}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          loading={view.isPending}
          onClick={async () => {
            try {
              const { url } = await view.mutateAsync(resume.fileId);
              if (!url || !/^https?:/.test(url)) throw Error();
              window.open(url, "_blank", "noopener,noreferrer");
            } catch {
              toast.error("Resume unavailable");
            }
          }}
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Open resume</span>
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          className="text-[var(--danger)] hover:bg-[var(--danger)]/10 hover:text-[var(--danger)]"
          aria-label={`Delete ${resume.fileName}`}
          onClick={() => setConfirmDeleteOpen(true)}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          <span>Delete</span>
        </Button>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title="Remove this resume?"
        description={`"${resume.fileName}" will be unlinked from your profile.`}
        confirmLabel="Delete"
        variant="danger"
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          onDelete(resume.fileId);
        }}
      />
    </div>
  );
}
