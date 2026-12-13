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
import { isApiError } from "@/lib/api/errors";
import {
  useDeleteResumeMutation,
  useResumeDownloadMutation,
  useResumesQuery,
  useSetPrimaryResumeMutation,
  useUploadResumeMutation,
} from "@/features/profile/hooks/use-profile";
import { ResumeCard } from "./ResumeCard";

/** Resume management section with upload dialog, primary switching, and warnings. */
export function ResumeSection() {
  const resumes = useResumesQuery();
  const uploadResume = useUploadResumeMutation();
  const setPrimary = useSetPrimaryResumeMutation();
  const deleteResume = useDeleteResumeMutation();
  const getSignedUrl = useResumeDownloadMutation();

  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const handleUpload = async () => {
    if (!selectedFile) return;
    try {
      await uploadResume.mutateAsync(selectedFile);
      toast.success("Resume uploaded", `${selectedFile.name} is ready.`);
      setSelectedFile(null);
      setUploadOpen(false);
    } catch (error) {
      toast.error("Upload failed", {
        description: isApiError(error) ? error.message : "Could not upload resume.",
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  const handleSetPrimary = async (id: number) => {
    try {
      await setPrimary.mutateAsync(id);
      toast.success("Primary resume updated");
    } catch (error) {
      toast.error("Could not update primary resume", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteResume.mutateAsync(id);
      toast.success("Resume deleted");
    } catch (error) {
      toast.error("Could not delete resume", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  const handleFetchSignedUrl = async (id: number): Promise<string> => {
    const res = await getSignedUrl.mutateAsync(id);
    return res.url;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          PDF format, max 2 MB. Your primary resume is pre-selected when applying.
        </p>
        <Button type="button" size="sm" onClick={() => setUploadOpen(true)}>
          <FilePlus2 className="h-4 w-4" aria-hidden="true" />
          <span>Upload resume</span>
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
          description="Upload at least one PDF resume before applying to placement drives."
          action={{ label: "Upload resume", onClick: () => setUploadOpen(true) }}
        />
      ) : (
        <div className="space-y-3">
          {resumes.data.map((resume) => (
            <ResumeCard
              key={resume.id}
              resume={resume}
              busy={setPrimary.isPending || deleteResume.isPending}
              onSetPrimary={(id) => void handleSetPrimary(id)}
              onDelete={(id) => void handleDelete(id)}
              onFetchSignedUrl={handleFetchSignedUrl}
            />
          ))}
        </div>
      )}

      <ResponsiveDialog
        open={uploadOpen}
        onOpenChange={(next) => {
          setUploadOpen(next);
          if (!next) setSelectedFile(null);
        }}
        title="Upload resume"
        description="PDF only, up to 2 MB."
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setUploadOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!selectedFile}
              loading={uploadResume.isPending}
              onClick={() => void handleUpload()}
            >
              Upload PDF
            </Button>
          </>
        }
      >
        <FileDropzone
          file={selectedFile}
          onFileChange={setSelectedFile}
          disabled={uploadResume.isPending}
        />
      </ResponsiveDialog>
    </div>
  );
}
