"use client";

import { useState } from "react";
import { CheckCircle2, Edit3, FileText, GraduationCap, Lock, Plus, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { toast } from "@/components/feedback/toaster";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { ResponsiveDialog } from "@/components/ui/ResponsiveDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useDeleteQualificationMutation,
  useQualificationsQuery,
  useSaveQualificationMutation,
  useUploadFileMutation,
} from "@/features/profile/hooks/use-profile";
import { isApiError } from "@/lib/api/errors";
import { capabilities } from "@/lib/config/capabilities";
import { MAX_RESUME_BYTES } from "@/lib/config/constants";
import { formatDate } from "@/lib/utils/date";
import { formatDecimal } from "@/lib/utils/format";
import { isFieldPopulated } from "@/lib/utils/null-only";
import { qualificationFormSchema } from "@/lib/validation/schemas";
import type { BiodataQualification, QualificationType } from "@/types/domain";

const LOCK_TOOLTIP = "Set already. Contact the placement cell to correct.";

const QUAL_TYPE_LABELS: Record<QualificationType, string> = {
  CLASS_10: "Class 10",
  CLASS_12: "Class 12",
  DIPLOMA: "Diploma",
  UG: "Undergraduate (UG)",
  PG: "Postgraduate (PG)",
  PHD: "PhD",
  OTHER: "Other",
};

const ALL_QUAL_TYPES: QualificationType[] = [
  "CLASS_10",
  "CLASS_12",
  "DIPLOMA",
  "UG",
  "PG",
  "PHD",
  "OTHER",
];

/** Sprint 02 qualifications section: create with doc, NULL-only fill on unverified, and delete unverified. */
export function QualificationsSection() {
  const qualsQuery = useQualificationsQuery();
  const saveQual = useSaveQualificationMutation();
  const deleteQual = useDeleteQualificationMutation();
  const uploadFile = useUploadFileMutation();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingQual, setEditingQual] = useState<BiodataQualification | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BiodataQualification | null>(null);

  const [qType, setQType] = useState<QualificationType>("CLASS_10");
  const [titleDraft, setTitleDraft] = useState("");
  const [instDraft, setInstDraft] = useState("");
  const [boardDraft, setBoardDraft] = useState("");
  const [admYearDraft, setAdmYearDraft] = useState("");
  const [passYearDraft, setPassYearDraft] = useState("");
  const [pctDraft, setPctDraft] = useState("");
  const [cgpaDraft, setCgpaDraft] = useState("");
  const [scaleDraft, setScaleDraft] = useState("");
  const [docFile, setDocFile] = useState<File[]>([]);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const qualifications = qualsQuery.data ?? [];
  const hasClass10 = qualifications.some((q) => q.qualificationType === "CLASS_10");
  const hasClass12 = qualifications.some((q) => q.qualificationType === "CLASS_12");

  const openCreateDialog = () => {
    setEditingQual(null);
    setQType(!hasClass10 ? "CLASS_10" : !hasClass12 ? "CLASS_12" : "DIPLOMA");
    setTitleDraft("");
    setInstDraft("");
    setBoardDraft("");
    setAdmYearDraft("");
    setPassYearDraft("");
    setPctDraft("");
    setCgpaDraft("");
    setScaleDraft("");
    setDocFile([]);
    setFormErrors({});
    setDialogOpen(true);
  };

  const openEditDialog = (qual: BiodataQualification) => {
    setEditingQual(qual);
    setQType(qual.qualificationType);
    setTitleDraft("");
    setInstDraft("");
    setBoardDraft("");
    setAdmYearDraft("");
    setPassYearDraft("");
    setPctDraft("");
    setCgpaDraft("");
    setScaleDraft("");
    setDocFile([]);
    setFormErrors({});
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrors({});

    const isCreate = editingQual === null;
    if (isCreate && capabilities.fileManager && !docFile.length) {
      setFormErrors({ fileIds: "Attach at least one supporting document" });
      return;
    }

    const effectiveAdm = isFieldPopulated(editingQual?.admissionYear)
      ? String(editingQual?.admissionYear ?? "")
      : admYearDraft.trim();
    const effectivePass = isFieldPopulated(editingQual?.passingYear)
      ? String(editingQual?.passingYear ?? "")
      : passYearDraft.trim();
    const effectivePct = isFieldPopulated(editingQual?.percentage)
      ? String(editingQual?.percentage ?? "")
      : pctDraft.trim();
    const effectiveCgpa = isFieldPopulated(editingQual?.cgpa)
      ? String(editingQual?.cgpa ?? "")
      : cgpaDraft.trim();
    const effectiveScale = isFieldPopulated(editingQual?.cgpaScale)
      ? String(editingQual?.cgpaScale ?? "")
      : scaleDraft.trim();

    const parsed = qualificationFormSchema.safeParse({
      qualificationType: editingQual?.qualificationType ?? qType,
      qualificationTitle: isFieldPopulated(editingQual?.qualificationTitle)
        ? (editingQual?.qualificationTitle ?? "")
        : titleDraft,
      institutionName: isFieldPopulated(editingQual?.institutionName)
        ? (editingQual?.institutionName ?? "")
        : instDraft,
      boardOrUniversity: isFieldPopulated(editingQual?.boardOrUniversity)
        ? (editingQual?.boardOrUniversity ?? "")
        : boardDraft,
      admissionYear: effectiveAdm,
      passingYear: effectivePass,
      percentage: effectivePct,
      cgpa: effectiveCgpa,
      cgpaScale: effectiveScale,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!next[key]) next[key] = issue.message;
      }
      setFormErrors(next);
      return;
    }

    try {
      const uploadedIds: number[] = [];
      if (capabilities.fileManager && docFile) {
        for (const file of docFile) {
          const uploaded = await uploadFile.mutateAsync(file);
          uploadedIds.push(uploaded.fileId);
        }
      }

      const payload = {
        ...(editingQual
          ? { qualificationId: editingQual.qualificationId }
          : { qualificationType: qType }),
        ...(!isFieldPopulated(editingQual?.qualificationTitle) && titleDraft.trim()
          ? { qualificationTitle: titleDraft.trim() }
          : {}),
        ...(!isFieldPopulated(editingQual?.institutionName) && instDraft.trim()
          ? { institutionName: instDraft.trim() }
          : {}),
        ...(!isFieldPopulated(editingQual?.boardOrUniversity) && boardDraft.trim()
          ? { boardOrUniversity: boardDraft.trim() }
          : {}),
        ...(!isFieldPopulated(editingQual?.admissionYear) && admYearDraft.trim()
          ? { admissionYear: Number(admYearDraft.trim()) }
          : {}),
        ...(!isFieldPopulated(editingQual?.passingYear) && passYearDraft.trim()
          ? { passingYear: Number(passYearDraft.trim()) }
          : {}),
        ...(!isFieldPopulated(editingQual?.percentage) && pctDraft.trim()
          ? { percentage: Number(pctDraft.trim()) }
          : {}),
        ...(!isFieldPopulated(editingQual?.cgpa) && cgpaDraft.trim()
          ? { cgpa: Number(cgpaDraft.trim()) }
          : {}),
        ...(!isFieldPopulated(editingQual?.cgpaScale) && scaleDraft.trim()
          ? { cgpaScale: Number(scaleDraft.trim()) }
          : {}),
        ...(uploadedIds.length ? { fileIds: uploadedIds } : {}),
      };

      const hasAnyNewField = Object.keys(payload).filter((k) => k !== "qualificationId").length > 0;
      if (!isCreate && !hasAnyNewField) {
        toast.info("Nothing new to save");
        setDialogOpen(false);
        return;
      }

      const res = await saveQual.mutateAsync(payload);
      if (res.updatedFields.length === 0 && res.attachedFiles.length === 0 && !isCreate) {
        toast.info("Nothing new to save");
      } else {
        toast.success(isCreate ? "Qualification added" : "Qualification updated");
      }
      setDialogOpen(false);
    } catch (error) {
      if (isApiError(error)) {
        const next: Record<string, string> = {};
        for (const [k, msgs] of Object.entries(error.fields ?? {})) {
          if (msgs[0]) next[k] = msgs[0];
        }
        setFormErrors(next);
        if (Object.keys(next).length === 0) {
          toast.error(error.message, { requestId: error.requestId });
        }
      } else {
        toast.error("Could not save qualification");
      }
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await deleteQual.mutateAsync(deleteTarget.qualificationId);
      toast.success("Qualification deleted");
      setDeleteTarget(null);
    } catch (error) {
      toast.error("Could not delete qualification", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  const busy = saveQual.isPending || uploadFile.isPending;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--fg-muted)]">
          Verified qualifications are locked. Unverified records allow filling missing fields or
          deleting.
        </p>
        <Button type="button" size="sm" onClick={openCreateDialog}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add qualification</span>
        </Button>
      </div>

      {qualsQuery.isPending ? (
        <CardListSkeleton rows={2} />
      ) : qualsQuery.isError ? (
        <ErrorState
          message="Could not load qualifications."
          requestId={isApiError(qualsQuery.error) ? qualsQuery.error.requestId : undefined}
          onRetry={() => void qualsQuery.refetch()}
        />
      ) : qualifications.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="No qualifications added"
          description="Add your Class 10, Class 12, or other academic qualifications."
          action={{ label: "Add qualification", onClick: openCreateDialog }}
        />
      ) : (
        <div className="space-y-3">
          {qualifications.map((q) => {
            const isVerified = q.verified === 1;
            return (
              <div
                key={q.qualificationId}
                className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">
                        {QUAL_TYPE_LABELS[q.qualificationType]}
                      </span>
                      {isVerified ? (
                        <Badge variant="success">
                          <CheckCircle2 className="mr-1 size-3" aria-hidden="true" />
                          Verified
                        </Badge>
                      ) : (
                        <Badge variant="warning">Pending verification</Badge>
                      )}
                    </div>
                    <p className="text-sm text-[var(--fg-muted)]">
                      {[q.qualificationTitle, q.institutionName, q.boardOrUniversity]
                        .filter(Boolean)
                        .join(" · ") || "Details pending"}
                    </p>
                    <p className="text-xs text-[var(--fg-muted)] tabular-nums">
                      {q.passingYear ? `Passing: ${q.passingYear}` : ""}
                      {isFieldPopulated(q.percentage) ? ` · ${formatDecimal(q.percentage)}%` : ""}
                      {isFieldPopulated(q.cgpa)
                        ? ` · CGPA ${formatDecimal(q.cgpa)}${
                            isFieldPopulated(q.cgpaScale) ? ` / ${formatDecimal(q.cgpaScale)}` : ""
                          }`
                        : ""}
                      {` · Updated ${formatDate(q.updatedAt)}`}
                    </p>
                    {q.documents.length > 0 ? (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {q.documents.map((doc) => (
                          <span
                            key={doc.fileId}
                            className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] bg-[var(--surface-muted)] px-2 py-0.5 text-xs text-[var(--fg-muted)]"
                          >
                            <FileText className="size-3" aria-hidden="true" />
                            {doc.fileName}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2">
                    {!isVerified ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openEditDialog(q)}
                      >
                        <Edit3 className="size-3.5" aria-hidden="true" />
                        <span>Fill missing</span>
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isVerified || deleteQual.isPending}
                      title={isVerified ? "Verified qualifications cannot be deleted" : undefined}
                      className="text-[var(--danger)] hover:bg-[var(--danger)]/10 hover:text-[var(--danger)] disabled:opacity-50"
                      onClick={() => setDeleteTarget(q)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      <span>Delete</span>
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ResponsiveDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={
          editingQual
            ? `Fill missing details · ${QUAL_TYPE_LABELS[editingQual.qualificationType]}`
            : "Add qualification"
        }
        description="Once a field is saved, it locks automatically. Verified records are fully locked."
      >
        <form onSubmit={handleSave} className="space-y-3" noValidate>
          <div className="space-y-1">
            <Label htmlFor="qual-type">Qualification type *</Label>
            <select
              id="qual-type"
              disabled={editingQual !== null}
              value={editingQual ? editingQual.qualificationType : qType}
              onChange={(e) => setQType(e.target.value as QualificationType)}
              className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)] disabled:opacity-70"
            >
              {ALL_QUAL_TYPES.map((t) => {
                const blocked =
                  !editingQual &&
                  ((t === "CLASS_10" && hasClass10) || (t === "CLASS_12" && hasClass12));
                return (
                  <option key={t} value={t} disabled={blocked}>
                    {QUAL_TYPE_LABELS[t]} {blocked ? "(Already added)" : ""}
                  </option>
                );
              })}
            </select>
            {formErrors.qualificationType ? (
              <p className="text-xs text-[var(--danger)]">{formErrors.qualificationType}</p>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <Label htmlFor="qual-title">Title / Stream</Label>
                {isFieldPopulated(editingQual?.qualificationTitle) ? (
                  <span title={LOCK_TOOLTIP}>
                    <Lock className="size-3 text-[var(--fg-muted)]" />
                  </span>
                ) : null}
              </div>
              <Input
                id="qual-title"
                disabled={isFieldPopulated(editingQual?.qualificationTitle)}
                value={
                  isFieldPopulated(editingQual?.qualificationTitle)
                    ? (editingQual?.qualificationTitle ?? "")
                    : titleDraft
                }
                placeholder="Class XII Science"
                onChange={(e) => setTitleDraft(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <Label htmlFor="qual-board">Board / University</Label>
                {isFieldPopulated(editingQual?.boardOrUniversity) ? (
                  <span title={LOCK_TOOLTIP}>
                    <Lock className="size-3 text-[var(--fg-muted)]" />
                  </span>
                ) : null}
              </div>
              <Input
                id="qual-board"
                disabled={isFieldPopulated(editingQual?.boardOrUniversity)}
                value={
                  isFieldPopulated(editingQual?.boardOrUniversity)
                    ? (editingQual?.boardOrUniversity ?? "")
                    : boardDraft
                }
                placeholder="CBSE"
                onChange={(e) => setBoardDraft(e.target.value)}
              />
            </div>

            <div className="space-y-1 sm:col-span-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="qual-inst">Institution name</Label>
                {isFieldPopulated(editingQual?.institutionName) ? (
                  <span title={LOCK_TOOLTIP}>
                    <Lock className="size-3 text-[var(--fg-muted)]" />
                  </span>
                ) : null}
              </div>
              <Input
                id="qual-inst"
                disabled={isFieldPopulated(editingQual?.institutionName)}
                value={
                  isFieldPopulated(editingQual?.institutionName)
                    ? (editingQual?.institutionName ?? "")
                    : instDraft
                }
                placeholder="School / College name"
                onChange={(e) => setInstDraft(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="qual-adm">Admission year</Label>
              <Input
                id="qual-adm"
                inputMode="numeric"
                disabled={isFieldPopulated(editingQual?.admissionYear)}
                value={
                  isFieldPopulated(editingQual?.admissionYear)
                    ? String(editingQual?.admissionYear ?? "")
                    : admYearDraft
                }
                placeholder="2022"
                onChange={(e) => setAdmYearDraft(e.target.value)}
              />
              {formErrors.admissionYear ? (
                <p className="text-xs text-[var(--danger)]">{formErrors.admissionYear}</p>
              ) : null}
            </div>

            <div className="space-y-1">
              <Label htmlFor="qual-pass">Passing year</Label>
              <Input
                id="qual-pass"
                inputMode="numeric"
                disabled={isFieldPopulated(editingQual?.passingYear)}
                value={
                  isFieldPopulated(editingQual?.passingYear)
                    ? String(editingQual?.passingYear ?? "")
                    : passYearDraft
                }
                placeholder="2024"
                onChange={(e) => setPassYearDraft(e.target.value)}
              />
              {formErrors.passingYear ? (
                <p className="text-xs text-[var(--danger)]">{formErrors.passingYear}</p>
              ) : null}
            </div>

            <div className="space-y-1">
              <Label htmlFor="qual-pct">Percentage (%)</Label>
              <Input
                id="qual-pct"
                inputMode="decimal"
                disabled={isFieldPopulated(editingQual?.percentage)}
                value={
                  isFieldPopulated(editingQual?.percentage)
                    ? formatDecimal(editingQual?.percentage)
                    : pctDraft
                }
                placeholder="92.50"
                onChange={(e) => setPctDraft(e.target.value)}
              />
              {formErrors.percentage ? (
                <p className="text-xs text-[var(--danger)]">{formErrors.percentage}</p>
              ) : null}
            </div>

            <div className="space-y-1">
              <Label htmlFor="qual-cgpa">CGPA / Scale</Label>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  id="qual-cgpa"
                  inputMode="decimal"
                  disabled={isFieldPopulated(editingQual?.cgpa)}
                  value={
                    isFieldPopulated(editingQual?.cgpa)
                      ? formatDecimal(editingQual?.cgpa)
                      : cgpaDraft
                  }
                  placeholder="9.40"
                  onChange={(e) => setCgpaDraft(e.target.value)}
                />
                <Input
                  id="qual-scale"
                  aria-label="CGPA scale"
                  inputMode="decimal"
                  disabled={isFieldPopulated(editingQual?.cgpaScale)}
                  value={
                    isFieldPopulated(editingQual?.cgpaScale)
                      ? formatDecimal(editingQual?.cgpaScale)
                      : scaleDraft
                  }
                  placeholder="10.00"
                  onChange={(e) => setScaleDraft(e.target.value)}
                />
              </div>
              {formErrors.cgpa ? (
                <p className="text-xs text-[var(--danger)]">{formErrors.cgpa}</p>
              ) : null}
              {formErrors.cgpaScale ? (
                <p className="text-xs text-[var(--danger)]">{formErrors.cgpaScale}</p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1">
            <Label>Supporting document {editingQual ? "(optional)" : "*"}</Label>
            {capabilities.fileManager ? (
              <div>
                <FileDropzone
                  file={null}
                  onFileChange={(f) => {
                    if (f) setDocFile((prev) => [...prev, f]);
                  }}
                  maxBytes={MAX_RESUME_BYTES}
                  accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                  allowedExtensions={[".pdf", ".png", ".jpg", ".jpeg"]}
                  invalidTypeMessage="Upload a PDF, PNG, or JPG file."
                  label="Upload marksheet or certificate (max 2 MB)"
                  disabled={busy}
                />
                {docFile.map((f, i) => (
                  <button
                    className="text-primary block py-2 text-sm"
                    type="button"
                    key={i}
                    onClick={() => setDocFile(docFile.filter((_, j) => i !== j))}
                  >
                    {f.name} ×
                  </button>
                ))}
              </div>
            ) : (
              <p className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-muted)]/50 px-3 py-2 text-xs text-[var(--fg-muted)]">
                Document upload is coming soon.
              </p>
            )}
            {formErrors.fileIds ? (
              <p className="text-xs text-[var(--danger)]">{formErrors.fileIds}</p>
            ) : null}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              {editingQual ? "Save missing fields" : "Save qualification"}
            </Button>
          </div>
        </form>
      </ResponsiveDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete qualification?"
        description={
          deleteTarget
            ? `Remove "${QUAL_TYPE_LABELS[deleteTarget.qualificationType]}" from your profile?`
            : ""
        }
        confirmLabel="Delete"
        variant="danger"
        loading={deleteQual.isPending}
        onConfirm={() => void handleDeleteConfirm()}
      />
    </div>
  );
}
