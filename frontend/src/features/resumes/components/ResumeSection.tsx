"use client";

import { useState } from "react";
import { FilePlus2, FileText } from "lucide-react";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { toast } from "@/components/feedback/toaster";
import { Button } from "@/components/ui/button";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { ResponsiveDialog } from "@/components/ui/ResponsiveDialog";
import {
  useDeleteResumeMutation,
  useResumesQuery,
  useSaveResumeMutation,
  useUploadFileMutation,
} from "@/features/profile/hooks/use-profile";
import { isApiError } from "@/lib/api/errors";
import { capabilities } from "@/lib/config/capabilities";
import { MAX_RESUME_BYTES } from "@/lib/config/constants";
import { ResumeCard } from "./ResumeCard";

/** Sprint 02 resume management section backed by /biodata/resumes/ and gated /files/. */
export function ResumeSection() {
  const resumes = useResumesQuery();
  const uploadFile = useUploadFileMutation();
  const saveResume = useSaveResumeMutation();
  const deleteResume = useDeleteResumeMutation();

  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const handleUpload = async () => {
    if (!selectedFile || !capabilities.fileManager) return;
    try {
      const uploaded = await uploadFile.mutateAsync(selectedFile);
      await saveResume.mutateAsync([uploaded.fileId]);
      toast.success("Resume uploaded", `${selectedFile.name} is attached to your profile.`);
      setSelectedFile(null);
      setUploadOpen(false);
    } catch (error) {
      toast.error("Upload failed", {
        description: isApiError(error) ? error.message : "Could not upload resume.",
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  const handleDelete = async (fileId: number) => {
    try {
      await deleteResume.mutateAsync(fileId);
      toast.success("Resume removed");
    } catch (error) {
      toast.error("Could not delete resume", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--fg-muted)]">
          {capabilities.fileManager
            ? "PDF format, max 2 MB."
            : "Document upload is coming soon."}
        </p>
        <Button
          type="button"
          size="sm"
          disabled={!capabilities.fileManager}
          title={!capabilities.fileManager ? "Document upload is coming soon" : undefined}
          onClick={() => setUploadOpen(true)}
        >
          <FilePlus2 className="h-4 w-4" aria-hidden="true" />
          <span>{capabilities.fileManager ? "Upload resume" : "Upload coming soon"}</span>
        </Button>
      </div>

      {resumes.isPending ? (
        <CardListSkeleton rows={2} />
      ) : resumes.isError ? (
        <ErrorState
          message="Could not load your resumes."
          requestId={isApiError(resumes.error) ? resumes.error.requestId : undefined}
          onRetry={() => void resumes.refetch()}
        />
      ) : resumes.data.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No resumes uploaded"
          description={
            capabilities.fileManager
              ? "Upload a PDF resume so it is linked to your placement profile."
              : "Document upload is coming soon. Existing resumes will appear here."
          }
          action={
            capabilities.fileManager
              ? { label: "Upload resume", onClick: () => setUploadOpen(true) }
              : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {resumes.data.map((resume) => (
            <ResumeCard
              key={resume.fileId}
              resume={resume}
              busy={deleteResume.isPending}
              onDelete={(id) => void handleDelete(id)}
            />
          ))}
        </div>
      )}

      <ResponsiveDialog
        open={uploadOpen}
        onOpenChange={(open) => {
          setUploadOpen(open);
          if (!open) setSelectedFile(null);
        }}
        title="Upload resume"
        description="PDF only, up to 2 MB."
      >
        <div className="space-y-4">
          <FileDropzone
            file={selectedFile}
            onFileChange={setSelectedFile}
            maxBytes={MAX_RESUME_BYTES}
            disabled={uploadFile.isPending || saveResume.isPending}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setUploadOpen(false)}
              disabled={uploadFile.isPending || saveResume.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleUpload()}
              disabled={!selectedFile}
              loading={uploadFile.isPending || saveResume.isPending}
            >
              Upload
            </Button>
          </div>
        </div>
      </ResponsiveDialog>
    </div>
  );
}
