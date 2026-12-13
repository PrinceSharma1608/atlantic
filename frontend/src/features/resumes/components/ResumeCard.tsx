"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Download,
  ExternalLink,
  Eye,
  FileText,
  MoreVertical,
  Star,
  Trash2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@radix-ui/react-dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@radix-ui/react-tooltip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ResponsiveDialog } from "@/components/ui/ResponsiveDialog";
import { useMediaQuery } from "@/hooks/use-media-query";
import { formatDate } from "@/lib/utils/date";
import { formatFileSize } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import type { ResumeItem } from "@/types/domain";

export interface ResumeCardProps {
  resume: ResumeItem;
  busy?: boolean;
  onSetPrimary: (id: number) => void;
  onDelete: (id: number) => void;
  onFetchSignedUrl: (id: number) => Promise<string>;
}

/** Resume item with primary star tooltip, warning tooltip + tap fallback, and accessible menu. */
export function ResumeCard({
  resume,
  busy = false,
  onSetPrimary,
  onDelete,
  onFetchSignedUrl,
}: ResumeCardProps) {
  const isDesktop = useMediaQuery("(min-width: 768px)", true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [warningsOpen, setWarningsOpen] = useState(false);

  const handlePreview = async () => {
    const url = await onFetchSignedUrl(resume.id);
    setPreviewUrl(url);
  };

  const handleDownload = async () => {
    const url = await onFetchSignedUrl(resume.id);
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-md border bg-surface p-4 transition-colors",
        resume.isPrimary ? "border-primary/45 bg-primary-soft/20" : "border-border",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-primary-soft text-primary-soft-foreground">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="truncate text-sm font-semibold text-foreground">{resume.name}</p>
              {resume.isPrimary ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      tabIndex={0}
                      className="inline-flex items-center gap-1 rounded-pill bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary-soft-foreground"
                    >
                      <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                      <span>Primary</span>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent className="z-50 rounded-sm border border-border bg-surface px-2.5 py-1 text-xs font-medium text-foreground shadow-card">
                    Primary resume used by default when applying
                  </TooltipContent>
                </Tooltip>
              ) : null}

              {resume.warnings.length > 0 ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => setWarningsOpen((v) => !v)}
                      aria-label={`Resume warnings: ${resume.warnings.join(", ")}`}
                      aria-expanded={warningsOpen}
                      className="inline-flex h-7 items-center gap-1 rounded-pill bg-warning-soft px-2 text-[11px] font-semibold text-warning-soft-foreground"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{resume.warnings.length}</span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="z-50 max-w-xs rounded-sm border border-border bg-surface p-2.5 text-xs text-foreground shadow-card">
                    <p className="font-semibold">Resume warnings</p>
                    <ul className="mt-1 list-disc pl-4 text-muted-foreground">
                      {resume.warnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  </TooltipContent>
                </Tooltip>
              ) : null}
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
              Uploaded {formatDate(resume.createdAt)} · {formatFileSize(resume.sizeBytes)}
            </p>
          </div>
        </div>

        {isDesktop ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                disabled={busy}
                aria-label={`Actions for ${resume.name}`}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-surface-muted hover:text-foreground"
              >
                <MoreVertical className="h-4 w-4" aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              sideOffset={6}
              className="z-50 min-w-44 rounded-md border border-border bg-surface p-1.5 shadow-elevated"
            >
              <DropdownMenuItem
                onSelect={() => void handlePreview()}
                className="flex min-h-9 cursor-pointer items-center gap-2 rounded-sm px-2.5 py-1.5 text-sm text-foreground outline-none hover:bg-surface-muted"
              >
                <Eye className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <span>Preview</span>
              </DropdownMenuItem>
              {!resume.isPrimary ? (
                <DropdownMenuItem
                  onSelect={() => onSetPrimary(resume.id)}
                  className="flex min-h-9 cursor-pointer items-center gap-2 rounded-sm px-2.5 py-1.5 text-sm text-foreground outline-none hover:bg-surface-muted"
                >
                  <Star className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Set as primary</span>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem
                onSelect={() => void handleDownload()}
                className="flex min-h-9 cursor-pointer items-center gap-2 rounded-sm px-2.5 py-1.5 text-sm text-foreground outline-none hover:bg-surface-muted"
              >
                <Download className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <span>Download</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator className="my-1 h-px bg-border" />
              <DropdownMenuItem
                onSelect={() => setConfirmDeleteOpen(true)}
                className="flex min-h-9 cursor-pointer items-center gap-2 rounded-sm px-2.5 py-1.5 text-sm text-danger outline-none hover:bg-danger-soft"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Delete</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => setMobileMenuOpen(true)}
            aria-label={`Actions for ${resume.name}`}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-surface-muted hover:text-foreground"
          >
            <MoreVertical className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>

      {warningsOpen && resume.warnings.length > 0 ? (
        <div className="rounded-sm border border-warning/30 bg-warning-soft px-3 py-2 text-xs text-warning-soft-foreground">
          <p className="font-semibold">Warnings:</p>
          <ul className="mt-1 list-disc pl-4">
            {resume.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <ResponsiveDialog
        open={mobileMenuOpen}
        onOpenChange={setMobileMenuOpen}
        title={resume.name}
        description={`${formatFileSize(resume.sizeBytes)} · Uploaded ${formatDate(resume.createdAt)}`}
      >
        <div className="flex flex-col gap-2">
          <Button
            type="button"
            variant="secondary"
            className="w-full justify-start"
            onClick={() => {
              setMobileMenuOpen(false);
              void handlePreview();
            }}
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
            <span>Preview</span>
          </Button>
          {!resume.isPrimary ? (
            <Button
              type="button"
              variant="secondary"
              className="w-full justify-start"
              onClick={() => {
                setMobileMenuOpen(false);
                onSetPrimary(resume.id);
              }}
            >
              <Star className="h-4 w-4" aria-hidden="true" />
              <span>Set as primary</span>
            </Button>
          ) : null}
          <Button
            type="button"
            variant="secondary"
            className="w-full justify-start"
            onClick={() => {
              setMobileMenuOpen(false);
              void handleDownload();
            }}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download</span>
          </Button>
          <Button
            type="button"
            variant="danger-soft"
            className="w-full justify-start"
            onClick={() => {
              setMobileMenuOpen(false);
              setConfirmDeleteOpen(true);
            }}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Delete resume</span>
          </Button>
        </div>
      </ResponsiveDialog>

      <ResponsiveDialog
        open={Boolean(previewUrl)}
        onOpenChange={(open) => {
          if (!open) setPreviewUrl(null);
        }}
        title={resume.name}
        description="Signed download link (expires in 5 minutes)."
        footer={
          previewUrl ? (
            <Button asChild>
              <a href={previewUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>Open PDF in new tab</span>
              </a>
            </Button>
          ) : null
        }
      >
        <div className="space-y-3 rounded-md border border-border bg-surface-muted/40 p-4 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-foreground">File size</span>
            <span className="tabular-nums text-muted-foreground">
              {formatFileSize(resume.sizeBytes)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-foreground">Status</span>
            <Badge variant={resume.isPrimary ? "primary" : "neutral"}>
              {resume.isPrimary ? "Primary" : "Secondary"}
            </Badge>
          </div>
          {resume.warnings.length > 0 ? (
            <div className="rounded-sm bg-warning-soft p-2.5 text-xs text-warning-soft-foreground">
              Warnings: {resume.warnings.join("; ")}
            </div>
          ) : null}
        </div>
      </ResponsiveDialog>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title="Delete resume?"
        description={`Remove "${resume.name}" from your profile? Past applications remain unaffected.`}
        confirmLabel="Delete"
        variant="danger"
        loading={busy}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          onDelete(resume.id);
        }}
      />
    </div>
  );
}
