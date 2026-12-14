"use client";

import * as React from "react";
import { FileText, UploadCloud, X } from "lucide-react";
import { MAX_RESUME_BYTES } from "@/lib/config/constants";
import { formatFileSize } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

export interface FileDropzoneProps {
  file: File | null;
  onFileChange: (file: File | null) => void;
  accept?: string;
  allowedExtensions?: string[];
  invalidTypeMessage?: string;
  maxBytes?: number;
  label?: string;
  error?: string;
  onValidationError?: (message: string) => void;
  disabled?: boolean;
}

/** Accessible file dropzone with client-side extension and size validation. */
export function FileDropzone({
  file,
  onFileChange,
  accept = "application/pdf,.pdf",
  allowedExtensions = [".pdf"],
  invalidTypeMessage = "Please upload a PDF file (.pdf).",
  maxBytes = MAX_RESUME_BYTES,
  label = "Upload resume (PDF, max 2 MB)",
  error,
  onValidationError,
  disabled = false,
}: FileDropzoneProps) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const [localError, setLocalError] = React.useState<string | null>(null);

  const displayError = error ?? localError;

  const validateAndAccept = (candidate: File | undefined) => {
    if (!candidate) return;
    const lowerName = candidate.name.toLowerCase();
    const matchesExtension = allowedExtensions.some((ext) => lowerName.endsWith(ext.toLowerCase()));
    const matchesPdfMime =
      allowedExtensions.includes(".pdf") && candidate.type === "application/pdf";
    if (!matchesExtension && !matchesPdfMime) {
      setLocalError(invalidTypeMessage);
      onValidationError?.(invalidTypeMessage);
      return;
    }
    if (candidate.size > maxBytes) {
      const msg = `File exceeds the ${formatFileSize(maxBytes)} limit.`;
      setLocalError(msg);
      onValidationError?.(msg);
      return;
    }
    setLocalError(null);
    onFileChange(candidate);
  };

  return (
    <div className="space-y-2">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (disabled) return;
          validateAndAccept(e.dataTransfer.files?.[0]);
        }}
        className={cn(
          "flex flex-col items-center justify-center rounded-md border-2 border-dashed p-6 text-center transition-colors",
          dragging ? "border-primary bg-primary-soft/50" : "border-border bg-surface",
          displayError ? "border-danger" : "",
          disabled ? "opacity-60" : "",
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          disabled={disabled}
          aria-label={label}
          className="sr-only"
          onChange={(e) => {
            validateAndAccept(e.target.files?.[0]);
            e.target.value = "";
          }}
        />

        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-pill bg-primary-soft text-primary-soft-foreground">
          <UploadCloud className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="text-sm font-medium text-foreground">{label}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Drag and drop here, or{" "}
          <button
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className="font-semibold text-primary underline underline-offset-2 hover:text-primary-hover"
          >
            browse from device
          </button>
        </p>
      </div>

      {file ? (
        <div className="flex items-center justify-between gap-3 rounded-sm border border-border bg-surface px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <FileText className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">{file.name}</p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {formatFileSize(file.size)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onFileChange(null)}
            aria-label={`Remove ${file.name}`}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-surface-muted hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {displayError ? (
        <p role="alert" className="text-xs font-medium text-danger">
          {displayError}
        </p>
      ) : null}
    </div>
  );
}
