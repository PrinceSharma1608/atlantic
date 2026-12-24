"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { CheckCircle2, ChevronDown, ChevronUp, Info, Lock, LogOut, Moon, Sun } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { toast } from "@/components/feedback/toaster";
import { fadeUp } from "@/components/motion/variants";
import { useTheme } from "@/components/providers/theme-provider";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { Stepper } from "@/components/ui/Stepper";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isApiError, useLogoutMutation } from "@/features/auth/hooks/use-auth";
import {
  useAcademicDetailsQuery,
  useBiodataOptionsQuery,
  usePersonalDetailsQuery,
  useQualificationsQuery,
  useResumesQuery,
  useSaveAcademicDetailsMutation,
  useSavePersonalDetailsMutation,
  useSaveQualificationMutation,
  useUploadResumesMutation,
  useUploadFileMutation,
} from "@/features/onboarding/hooks/use-onboarding";
import { deriveOnboardingStep } from "@/lib/biodata/completeness";
import { capabilities } from "@/lib/config/capabilities";
import { MAX_RESUME_BYTES } from "@/lib/config/constants";
import { getSemesterCountForDegree } from "@/lib/config/semester-slots";
import { formatDecimal, toFiniteNumber } from "@/lib/utils/format";
import {
  isFieldPopulated,
  isMaskedIdentityValue,
  pickNullOnlyPayload,
} from "@/lib/utils/null-only";
import {
  aadhaarValidator,
  dobValidator,
  genderValidator,
  indianPhoneValidator,
  nameValidator,
  panValidator,
  personalEmailValidator,
  qualificationFormSchema,
  sgpaValidator,
  yearValidator,
} from "@/lib/validation/schemas";
import type { BiodataQualification, QualificationType, User } from "@/types/domain";

const LOCK_TOOLTIP = "Set already. Contact the placement cell to correct.";

const ONBOARDING_STEPS = [
  { id: "personal", title: "Personal details", description: "Contact, DOB & identity" },
  { id: "academic", title: "Academic details", description: "Program & semester SGPAs" },
  {
    id: "documents",
    title: "Documents",
    description: capabilities.fileManager ? "Class 10, 12 & resume" : "Complete later on profile",
  },
];

export interface OnboardingWizardProps {
  initialUser: User;
}

function LockBadge() {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] bg-[var(--surface-muted)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--fg-muted)]"
      title={LOCK_TOOLTIP}
    >
      <Lock className="size-3" aria-hidden="true" />
      Locked
    </span>
  );
}

type SchoolDetails = {
  institutionName?: string;
  admissionYear?: number;
  cgpa?: number;
  cgpaScale?: number;
  qualificationTitle?: string;
};
function SchoolFields({
  value,
  set,
  existing,
  title = false,
}: {
  value: SchoolDetails;
  set: (v: SchoolDetails) => void;
  existing?: BiodataQualification;
  title?: boolean;
}) {
  return (
    <details className="border-border rounded-lg border p-3 text-sm">
      <summary className="cursor-pointer font-medium">
        Institution, admission year and grades (optional)
      </summary>
      <div className="grid gap-3 pt-3 sm:grid-cols-2">
        {(
          [
            ["qualificationTitle", "Qualification title"],
            ["institutionName", "Institution"],
            ["admissionYear", "Admission year"],
            ["cgpa", "CGPA"],
            ["cgpaScale", "CGPA scale"],
          ] as const
        ).map(([k, label]) => {
          if (k === "qualificationTitle" && !title) return null;
          const text = k === "qualificationTitle" || k === "institutionName";
          return (
            <label key={k}>
              {label}
              <Input
                type={text ? "text" : "number"}
                step={k === "admissionYear" ? 1 : "any"}
                value={existing?.[k] ?? value[k] ?? ""}
                disabled={existing?.[k] != null}
                onChange={(e) =>
                  set({
                    ...value,
                    [k]: !e.target.value
                      ? undefined
                      : text
                        ? e.target.value
                        : Number(e.target.value),
                  })
                }
              />
            </label>
          );
        })}
      </div>
    </details>
  );
}
interface QualQuickCardProps {
  type: Extract<QualificationType, "CLASS_10" | "CLASS_12">;
  label: string;
  existing?: BiodataQualification;
  onSaved: () => void;
}

const BOARD_OPTIONS = ["CBSE", "ICSE", "ISC", "State Board", "Other"] as const;

function QualificationQuickCard({ type, label, existing, onSaved }: QualQuickCardProps) {
  const uploadFile = useUploadFileMutation();
  const saveQualification = useSaveQualificationMutation();

  const [details, saveDetails] = useState<SchoolDetails>({});
  const [boardChoice, setBoardChoice] = useState("");
  const [customBoard, setCustomBoard] = useState("");
  const [passingYear, setPassingYear] = useState("");
  const [percentage, setPercentage] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const hasDocument = Boolean(existing && existing.documents.length > 0);
  const boardLocked = isFieldPopulated(existing?.boardOrUniversity);
  const yearLocked = isFieldPopulated(existing?.passingYear);
  const pctLocked = isFieldPopulated(existing?.percentage);

  const handleSave = async () => {
    setErrorText(null);
    if (!file) {
      setErrorText("Attach your marksheet before saving");
      return;
    }

    const chosenBoard = boardChoice === "Other" ? customBoard.trim() : boardChoice.trim();
    const effectiveBoard = boardLocked ? (existing?.boardOrUniversity ?? "") : chosenBoard;
    const effectiveYear = yearLocked ? String(existing?.passingYear ?? "") : passingYear.trim();
    const effectivePct = pctLocked ? String(existing?.percentage ?? "") : percentage.trim();

    if (!effectiveBoard) {
      setErrorText("Enter board or university name");
      return;
    }

    const parsed = qualificationFormSchema.safeParse({
      qualificationType: type,
      boardOrUniversity: effectiveBoard,
      passingYear: effectiveYear,
      percentage: effectivePct,
    });
    if (!parsed.success) {
      setErrorText(parsed.error.issues[0]?.message ?? "Check qualification details");
      return;
    }

    try {
      const uploaded = await uploadFile.mutateAsync(file);
      await saveQualification.mutateAsync({
        ...details,
        qualificationId: existing?.qualificationId,
        qualificationType: existing ? undefined : type,
        boardOrUniversity: boardLocked ? undefined : effectiveBoard,
        passingYear: yearLocked || !effectiveYear ? undefined : Number(effectiveYear),
        percentage: pctLocked || !effectivePct ? undefined : Number(effectivePct),
        fileIds: [uploaded.fileId],
      });
      setFile(null);
      toast.success(`${label} uploaded and linked`);
      onSaved();
    } catch (error) {
      if (isApiError(error)) {
        const firstFieldMsg = error.fields ? Object.values(error.fields)[0]?.[0] : undefined;
        setErrorText(firstFieldMsg ?? error.message);
      } else {
        setErrorText("Could not save qualification");
      }
    }
  };

  const pending = uploadFile.isPending || saveQualification.isPending;

  return (
    <div className="space-y-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-muted)]/40 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">{label}</p>
        {hasDocument ? (
          <Badge variant="success">
            <CheckCircle2 className="mr-1 size-3.5" aria-hidden="true" />
            Uploaded
          </Badge>
        ) : (
          <Badge variant="neutral">Pending</Badge>
        )}
      </div>

      {hasDocument && existing ? (
        <p className="text-xs text-[var(--fg-muted)]">
          {existing.boardOrUniversity ?? label}
          {existing.passingYear ? ` · ${existing.passingYear}` : ""}
          {isFieldPopulated(existing.percentage) ? ` · ${formatDecimal(existing.percentage)}%` : ""}
          {` · File: ${existing.documents[0]?.fileName ?? "Attached"}`}
        </p>
      ) : (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor={`${type}-board`} className="text-xs">
                Board / University
              </Label>
              {boardLocked ? (
                <Input id={`${type}-board`} value={existing?.boardOrUniversity ?? ""} disabled />
              ) : (
                <div className="space-y-1.5">
                  <select
                    id={`${type}-board`}
                    value={boardChoice}
                    onChange={(e) => setBoardChoice(e.target.value)}
                    className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                  >
                    <option value="">Select board</option>
                    {BOARD_OPTIONS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                  {boardChoice === "Other" ? (
                    <Input
                      id={`${type}-board-custom`}
                      value={customBoard}
                      placeholder="Enter board or university"
                      onChange={(e) => setCustomBoard(e.target.value)}
                    />
                  ) : null}
                </div>
              )}
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${type}-year`} className="text-xs">
                Passing year
              </Label>
              <Input
                id={`${type}-year`}
                inputMode="numeric"
                value={yearLocked ? String(existing?.passingYear ?? "") : passingYear}
                disabled={yearLocked}
                placeholder="2023"
                onChange={(e) => setPassingYear(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${type}-pct`} className="text-xs">
                Percentage (%)
              </Label>
              <Input
                id={`${type}-pct`}
                inputMode="decimal"
                value={pctLocked ? formatDecimal(existing?.percentage) : percentage}
                disabled={pctLocked}
                placeholder="92.50"
                onChange={(e) => setPercentage(e.target.value)}
              />
            </div>
          </div>

          <SchoolFields existing={existing} title value={details} set={saveDetails} />
          <FileDropzone
            file={file}
            onFileChange={setFile}
            maxBytes={MAX_RESUME_BYTES}
            accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
            allowedExtensions={[".pdf", ".png", ".jpg", ".jpeg"]}
            invalidTypeMessage="Upload a PDF, PNG, or JPG file."
            label={`Attach ${label} marksheet (PDF/JPG/PNG, max 2 MB)`}
            disabled={pending}
          />

          {errorText ? (
            <p className="text-xs text-[var(--danger)]" role="alert">
              {errorText}
            </p>
          ) : null}

          <div className="flex justify-end">
            <Button type="button" size="sm" onClick={handleSave} loading={pending}>
              Save {label}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Resumable 3-step onboarding wizard aligned with Sprint 02 Biodata endpoints. */
export function OnboardingWizard({ initialUser }: OnboardingWizardProps) {
  const router = useRouter();
  const { resolvedTheme, toggleTheme } = useTheme();
  const logout = useLogoutMutation();

  const personalQuery = usePersonalDetailsQuery();
  const academicQuery = useAcademicDetailsQuery();
  const qualificationsQuery = useQualificationsQuery();
  const resumesQuery = useResumesQuery();

  const biodataOptionsQuery = useBiodataOptionsQuery();

  const savePersonal = useSavePersonalDetailsMutation();
  const saveAcademic = useSaveAcademicDetailsMutation();
  const uploadFile = useUploadFileMutation();
  const saveResume = useUploadResumesMutation();
  const saveQualification = useSaveQualificationMutation();

  const personal = personalQuery.data;
  const academic = academicQuery.data;
  const qualifications = qualificationsQuery.data ?? [];
  const resumes = resumesQuery.data ?? [];

  const [manualStep, setManualStep] = useState<0 | 1 | 2 | null>(null);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);

  // Step 1 drafts (only submitted for fields that are currently null on backend)
  const [nameDraft, setNameDraft] = useState("");
  const [personalEmailDraft, setPersonalEmailDraft] = useState("");
  const [phoneDraft, setPhoneDraft] = useState("");
  const [whatsappDraft, setWhatsappDraft] = useState("");
  const [sameAsPhone, setSameAsPhone] = useState(false);
  const [dobDraft, setDobDraft] = useState("");
  const [genderDraft, setGenderDraft] = useState("");
  const [identityOpen, setIdentityOpen] = useState(false);
  const [aadhaarDraft, setAadhaarDraft] = useState("");
  const [panDraft, setPanDraft] = useState("");
  const [personalErrors, setPersonalErrors] = useState<Record<string, string>>({});

  // Step 2 drafts
  const [selectedDegreeId, setSelectedDegreeId] = useState<number | null>(null);
  const [selectedProgramId, setSelectedProgramId] = useState<number | null>(null);
  const [admissionYearDraft, setAdmissionYearDraft] = useState("");
  const [graduationYearDraft, setGraduationYearDraft] = useState("");
  const [history, updateHistory] = useState({
    activeBacklogs: "",
    totalBacklogs: "",
    educationGapYears: "",
    lateralEntry: "",
  });
  const [sgpaDrafts, setSgpaDrafts] = useState<Record<number, string>>({});
  const [academicErrors, setAcademicErrors] = useState<Record<string, string>>({});

  // Step 3 resume & additional qualification drafts
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [otherQualType, setOtherQualType] = useState<QualificationType>("UG");
  const [otherDetails, setOtherDetails] = useState<SchoolDetails>({});
  const [otherQualTitle, setOtherQualTitle] = useState("");
  const [otherQualBoard, setOtherQualBoard] = useState("");
  const [otherQualYear, setOtherQualYear] = useState("");
  const [otherQualPct, setOtherQualPct] = useState("");
  const [otherQualFile, setOtherQualFile] = useState<File | null>(null);
  const [otherQualError, setOtherQualError] = useState<string | null>(null);

  const activeDegreeId = academic?.degreeId ?? selectedDegreeId;

  const degrees = biodataOptionsQuery.data?.degrees ?? [];
  const programs =
    biodataOptionsQuery.data?.programs.filter((p) => p.degreeId === activeDegreeId) ?? [];

  const derivedStep =
    personal && academic
      ? deriveOnboardingStep({
          personal,
          academic,
          qualifications,
          resumes,
          fileManagerReady: capabilities.fileManager,
        })
      : (Math.min(2, Math.max(0, initialUser.onboardingStep)) as 0 | 1 | 2);

  const step = manualStep ?? (derivedStep === "complete" ? 2 : derivedStep);

  // Determine semester count based on chosen or saved degree_code.
  const activeDegreeCode =
    academic?.degreeCode ?? degrees.find((d) => d.degreeId === activeDegreeId)?.degreeCode ?? null;
  const semesterCount = getSemesterCountForDegree(activeDegreeCode);

  const savedSemesterMap = new Map<number, number | string | null>();
  for (const row of academic?.semesterResults ?? []) {
    savedSemesterMap.set(row.semester, row.sgpa);
  }

  const availableSemesters =
    academic?.availableSemesters ?? biodataOptionsQuery.data?.availableSemesters;
  const availableSemSet = Array.isArray(availableSemesters)
    ? new Set(availableSemesters.map((s) => s.semester))
    : null;
  const visibleSemesters = Array.from(
    { length: Math.max(semesterCount, ...(availableSemSet ?? []), ...savedSemesterMap.keys()) },
    (_, i) => i + 1,
  ).filter(
    (sem) =>
      availableSemSet === null ||
      availableSemSet.has(sem) ||
      toFiniteNumber(savedSemesterMap.get(sem)) !== null,
  );
  const otherQualTypes = (
    biodataOptionsQuery.data?.qualificationTypes ?? [
      "CLASS_10",
      "CLASS_12",
      "DIPLOMA",
      "UG",
      "PG",
      "PHD",
      "OTHER",
    ]
  ).filter((t) => t !== "CLASS_10" && t !== "CLASS_12");

  const handlePersonalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    const nameLocked = Boolean(personal?.name && personal.name.trim().length > 0);
    const emailLocked = Boolean(personal?.personalEmail?.trim());
    const phoneLocked = Boolean(personal?.phoneNo?.trim());
    const whatsappLocked = Boolean(personal?.whatsappNo?.trim());
    const dobLocked = Boolean(personal?.dateOfBirth?.trim());
    const genderLocked = Boolean(personal?.gender?.trim());
    const aadhaarLocked =
      isFieldPopulated(personal?.aadhaarNo) || isMaskedIdentityValue(personal?.aadhaarNo);
    const panLocked = isFieldPopulated(personal?.panNo) || isMaskedIdentityValue(personal?.panNo);

    if (!nameLocked) {
      const check = nameValidator.safeParse(nameDraft);
      if (!check.success) nextErrors.name = check.error.issues[0]?.message ?? "Required";
    }
    if (!emailLocked) {
      const check = personalEmailValidator.safeParse(personalEmailDraft);
      if (!check.success) nextErrors.personalEmail = check.error.issues[0]?.message ?? "Invalid";
    }
    if (!phoneLocked) {
      const check = indianPhoneValidator.safeParse(phoneDraft);
      if (!check.success) nextErrors.phoneNo = check.error.issues[0]?.message ?? "Invalid";
    }
    const effectiveWhatsapp = sameAsPhone
      ? phoneLocked
        ? (personal?.phoneNo ?? "")
        : phoneDraft.trim()
      : whatsappDraft.trim();
    if (!whatsappLocked && effectiveWhatsapp) {
      const check = indianPhoneValidator.safeParse(effectiveWhatsapp);
      if (!check.success) nextErrors.whatsappNo = check.error.issues[0]?.message ?? "Invalid";
    }
    if (!dobLocked) {
      const check = dobValidator.safeParse(dobDraft);
      if (!check.success) nextErrors.dateOfBirth = check.error.issues[0]?.message ?? "Invalid";
    }
    if (!genderLocked) {
      const check = genderValidator.safeParse(genderDraft);
      if (!check.success) nextErrors.gender = check.error.issues[0]?.message ?? "Required";
    }
    if (!aadhaarLocked && aadhaarDraft.trim()) {
      const check = aadhaarValidator.safeParse(aadhaarDraft);
      if (!check.success) nextErrors.aadhaarNo = check.error.issues[0]?.message ?? "Invalid";
    }
    if (!panLocked && panDraft.trim()) {
      const check = panValidator.safeParse(panDraft);
      if (!check.success) nextErrors.panNo = check.error.issues[0]?.message ?? "Invalid";
    }

    if (Object.keys(nextErrors).length > 0) {
      setPersonalErrors(nextErrors);
      return;
    }
    setPersonalErrors({});

    const payload = pickNullOnlyPayload(
      personal,
      {
        name: nameLocked ? undefined : nameDraft.trim(),
        personalEmail: emailLocked ? undefined : personalEmailDraft.trim(),
        phoneNo: phoneLocked ? undefined : phoneDraft.trim(),
        whatsappNo: whatsappLocked || !effectiveWhatsapp ? undefined : effectiveWhatsapp,
        dateOfBirth: dobLocked ? undefined : dobDraft.trim(),
        gender: genderLocked ? undefined : genderDraft,
        aadhaarNo:
          aadhaarLocked || !aadhaarDraft.trim() || isMaskedIdentityValue(aadhaarDraft)
            ? undefined
            : aadhaarDraft.trim(),
        panNo:
          panLocked || !panDraft.trim() || isMaskedIdentityValue(panDraft)
            ? undefined
            : panDraft.trim().toUpperCase(),
      },
      [
        "name",
        "personalEmail",
        "phoneNo",
        "whatsappNo",
        "dateOfBirth",
        "gender",
        "aadhaarNo",
        "panNo",
      ] as const,
    );

    if (Object.keys(payload).length === 0) {
      toast.info("Nothing new to save");
      setManualStep(1);
      return;
    }

    try {
      await savePersonal.mutateAsync(payload);
      toast.success("Personal details saved");
      setManualStep(1);
    } catch (error) {
      if (isApiError(error)) {
        const mapped: Record<string, string> = {};
        for (const [k, msgs] of Object.entries(error.fields ?? {})) {
          if (msgs[0]) mapped[k] = msgs[0];
        }
        setPersonalErrors(mapped);
        if (Object.keys(mapped).length === 0) {
          toast.error(error.message);
        }
      } else {
        toast.error("Could not save personal details");
      }
    }
  };

  const handleAcademicSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    const programLocked = isFieldPopulated(academic?.programId);
    const admLocked = isFieldPopulated(academic?.admissionYear);
    const gradLocked = isFieldPopulated(academic?.graduationYear);

    if (!programLocked && !selectedProgramId) {
      nextErrors.programId = "Select your degree and program";
    }

    const effectiveAdm = admLocked ? academic?.admissionYear : Number(admissionYearDraft);
    if (!admLocked) {
      const check = yearValidator.safeParse(admissionYearDraft);
      if (!check.success) nextErrors.admissionYear = check.error.issues[0]?.message ?? "Invalid";
    }

    const effectiveGrad = gradLocked ? academic?.graduationYear : Number(graduationYearDraft);
    if (!gradLocked) {
      const check = yearValidator.safeParse(graduationYearDraft);
      if (!check.success) nextErrors.graduationYear = check.error.issues[0]?.message ?? "Invalid";
    }

    if (
      typeof effectiveAdm === "number" &&
      Number.isInteger(effectiveAdm) &&
      typeof effectiveGrad === "number" &&
      Number.isInteger(effectiveGrad) &&
      effectiveGrad < effectiveAdm
    ) {
      nextErrors.graduationYear = "Graduation year cannot be before admission year";
    }

    const extra: import("@/features/profile/hooks/use-profile").AcademicDetailsSavePayload = {};
    for (const k of ["activeBacklogs", "totalBacklogs", "educationGapYears"] as const) {
      if (academic?.[k] == null && history[k] !== "") {
        const n = Number(history[k]);
        if (!Number.isInteger(n) || n < 0 || n > 32767)
          nextErrors.history = "Use non-negative whole numbers.";
        else extra[k] = n;
      }
    }
    if (academic?.lateralEntry == null && history.lateralEntry)
      extra.lateralEntry = history.lateralEntry === "yes";
    if (
      (academic?.activeBacklogs ?? extra.activeBacklogs ?? 0) >
      (academic?.totalBacklogs ?? extra.totalBacklogs ?? Infinity)
    )
      nextErrors.history = "Active backlogs cannot exceed total backlogs.";
    const newSemesters: Array<{ semester: number; sgpa: number }> = [];
    for (const sem of visibleSemesters) {
      const saved = savedSemesterMap.get(sem);
      if (toFiniteNumber(saved) !== null) continue;
      const raw = (sgpaDrafts[sem] ?? "").trim();
      if (!raw) continue;
      const check = sgpaValidator.safeParse(raw);
      if (!check.success) {
        nextErrors[`sgpa_${sem}`] = check.error.issues[0]?.message ?? "Invalid SGPA";
      } else {
        newSemesters.push({ semester: sem, sgpa: Number(raw) });
      }
    }

    const hasExistingSgpa = Array.from(savedSemesterMap.values()).some(
      (v) => toFiniteNumber(v) !== null,
    );
    if (visibleSemesters.length > 0 && !hasExistingSgpa && newSemesters.length === 0) {
      nextErrors.semesterResults = "Enter at least one semester SGPA";
    }

    if (Object.keys(nextErrors).length > 0) {
      setAcademicErrors(nextErrors);
      return;
    }
    setAcademicErrors({});

    const payload = {
      ...extra,
      ...(programLocked || !selectedProgramId ? {} : { programId: selectedProgramId }),
      ...(admLocked ? {} : { admissionYear: Number(admissionYearDraft) }),
      ...(gradLocked ? {} : { graduationYear: Number(graduationYearDraft) }),
      ...(newSemesters.length > 0 ? { semesterResults: newSemesters } : {}),
    };

    if (Object.keys(payload).length === 0) {
      toast.info("Nothing new to save");
      setManualStep(2);
      return;
    }

    try {
      await saveAcademic.mutateAsync(payload);
      toast.success("Academic details saved");
      if (!academic?.programId || !academic.admissionYear) {
        const saved = await academicQuery.refetch({ cancelRefetch: false });
        if (saved.data?.availableSemesters?.length && !newSemesters.length) {
          setManualStep(1);
          toast.info("Your semesters are ready. Enter available grades below.");
          return;
        }
      }
      setManualStep(2);
    } catch (error) {
      if (isApiError(error)) {
        const mapped: Record<string, string> = {};
        for (const [k, msgs] of Object.entries(error.fields ?? {})) {
          if (msgs[0]) mapped[k] = msgs[0];
        }
        setAcademicErrors(mapped);
        if (Object.keys(mapped).length === 0) {
          toast.error(error.message);
        }
      } else {
        toast.error("Could not save academic details");
      }
    }
  };

  const handleResumeUpload = async () => {
    setResumeError(null);
    if (!resumeFile) {
      setResumeError("Select a PDF resume first");
      return;
    }
    try {
      await saveResume.mutateAsync([resumeFile]);
      setResumeFile(null);
      toast.success("Resume uploaded");
    } catch (error) {
      if (isApiError(error)) {
        const firstMsg = error.fields ? Object.values(error.fields)[0]?.[0] : undefined;
        setResumeError(firstMsg ?? error.message);
      } else {
        setResumeError("Could not upload resume");
      }
    }
  };

  const class10 = qualifications.find((q) => q.qualificationType === "CLASS_10");
  const class12 = qualifications.find((q) => q.qualificationType === "CLASS_12");
  const docsReady =
    Boolean(class10 && class10.documents.length > 0) &&
    Boolean(class12 && class12.documents.length > 0) &&
    resumes.length > 0;

  const personalNamePopulated = Boolean(personal?.name && personal.name.trim().length > 0);
  const personalEmailPopulated = Boolean(personal?.personalEmail?.trim());
  const phonePopulated = Boolean(personal?.phoneNo?.trim());
  const whatsappPopulated = Boolean(personal?.whatsappNo?.trim());
  const dobPopulated = Boolean(personal?.dateOfBirth?.trim());
  const genderPopulated = Boolean(personal?.gender?.trim());
  const aadhaarPopulated =
    isFieldPopulated(personal?.aadhaarNo) || isMaskedIdentityValue(personal?.aadhaarNo);
  const panPopulated = isFieldPopulated(personal?.panNo) || isMaskedIdentityValue(personal?.panNo);

  const programPopulated = isFieldPopulated(academic?.programId);
  const admPopulated = isFieldPopulated(academic?.admissionYear);
  const gradPopulated = isFieldPopulated(academic?.graduationYear);

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--fg)]">
      <header className="border-b border-[var(--border)] bg-[var(--surface)]/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} mode`}
              onClick={toggleTheme}
            >
              {resolvedTheme === "dark" ? (
                <Sun className="size-4" aria-hidden="true" />
              ) : (
                <Moon className="size-4" aria-hidden="true" />
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setExitConfirmOpen(true)}
            >
              <LogOut className="size-3.5" aria-hidden="true" />
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Complete your Atlantic profile
          </h1>
          <p className="text-sm text-[var(--fg-muted)]">
            Your progress saves as you complete each step. Any field saved to your profile locks
            automatically — contact the placement cell if a correction is needed later.
          </p>
        </div>

        <Stepper steps={ONBOARDING_STEPS} currentStep={step} />

        <motion.div variants={fadeUp} initial="hidden" animate="show" key={step}>
          {step === 0 ? (
            <Card className="p-6">
              <form onSubmit={handlePersonalSubmit} className="space-y-4" noValidate>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="ob-name">Full name *</Label>
                      {personalNamePopulated ? <LockBadge /> : null}
                    </div>
                    <Input
                      id="ob-name"
                      value={personalNamePopulated ? (personal?.name ?? "") : nameDraft}
                      disabled={personalNamePopulated}
                      title={personalNamePopulated ? LOCK_TOOLTIP : undefined}
                      placeholder="Aarav Sharma"
                      onChange={(e) => setNameDraft(e.target.value)}
                    />
                    {personalErrors.name ? (
                      <p className="text-xs text-[var(--danger)]">{personalErrors.name}</p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="ob-personal-email">Personal email *</Label>
                      {personalEmailPopulated ? <LockBadge /> : null}
                    </div>
                    <Input
                      id="ob-personal-email"
                      type="email"
                      value={
                        personalEmailPopulated
                          ? (personal?.personalEmail ?? "")
                          : personalEmailDraft
                      }
                      disabled={personalEmailPopulated}
                      title={personalEmailPopulated ? LOCK_TOOLTIP : undefined}
                      placeholder="name@gmail.com"
                      onChange={(e) => setPersonalEmailDraft(e.target.value)}
                    />
                    {personalErrors.personalEmail ? (
                      <p className="text-xs text-[var(--danger)]">{personalErrors.personalEmail}</p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="ob-gender">Gender *</Label>
                      {genderPopulated ? <LockBadge /> : null}
                    </div>
                    <select
                      id="ob-gender"
                      value={genderPopulated ? (personal?.gender ?? "") : genderDraft}
                      disabled={genderPopulated}
                      title={genderPopulated ? LOCK_TOOLTIP : undefined}
                      onChange={(e) => setGenderDraft(e.target.value)}
                      className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      <option value="">Select gender</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                    {personalErrors.gender ? (
                      <p className="text-xs text-[var(--danger)]">{personalErrors.gender}</p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="ob-phone">Mobile number *</Label>
                      {phonePopulated ? <LockBadge /> : null}
                    </div>
                    <Input
                      id="ob-phone"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={phonePopulated ? (personal?.phoneNo ?? "") : phoneDraft}
                      disabled={phonePopulated}
                      title={phonePopulated ? LOCK_TOOLTIP : undefined}
                      placeholder="9876543210"
                      onChange={(e) => setPhoneDraft(e.target.value)}
                    />
                    {personalErrors.phoneNo ? (
                      <p className="text-xs text-[var(--danger)]">{personalErrors.phoneNo}</p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="ob-whatsapp">WhatsApp number</Label>
                      {whatsappPopulated ? (
                        <LockBadge />
                      ) : (
                        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-[var(--fg-muted)]">
                          <input
                            type="checkbox"
                            checked={sameAsPhone}
                            onChange={(e) => {
                              setSameAsPhone(e.target.checked);
                              if (e.target.checked) {
                                setWhatsappDraft(
                                  phonePopulated ? (personal?.phoneNo ?? "") : phoneDraft,
                                );
                              }
                            }}
                            className="size-3.5 accent-[var(--accent)]"
                          />
                          Same as phone
                        </label>
                      )}
                    </div>
                    <Input
                      id="ob-whatsapp"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={
                        whatsappPopulated
                          ? (personal?.whatsappNo ?? "")
                          : sameAsPhone
                            ? phonePopulated
                              ? (personal?.phoneNo ?? "")
                              : phoneDraft
                            : whatsappDraft
                      }
                      disabled={whatsappPopulated || sameAsPhone}
                      title={whatsappPopulated ? LOCK_TOOLTIP : undefined}
                      placeholder="9876543210"
                      onChange={(e) => setWhatsappDraft(e.target.value)}
                    />
                    {personalErrors.whatsappNo ? (
                      <p className="text-xs text-[var(--danger)]">{personalErrors.whatsappNo}</p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="ob-dob">Date of birth *</Label>
                      {dobPopulated ? <LockBadge /> : null}
                    </div>
                    <Input
                      id="ob-dob"
                      type="date"
                      value={dobPopulated ? (personal?.dateOfBirth ?? "") : dobDraft}
                      disabled={dobPopulated}
                      title={dobPopulated ? LOCK_TOOLTIP : undefined}
                      onChange={(e) => setDobDraft(e.target.value)}
                    />
                    {personalErrors.dateOfBirth ? (
                      <p className="text-xs text-[var(--danger)]">{personalErrors.dateOfBirth}</p>
                    ) : null}
                  </div>
                </div>

                {/* Collapsed optional identity details (Aadhaar / PAN with autocomplete off) */}
                <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-muted)]/40">
                  <button
                    type="button"
                    aria-expanded={identityOpen}
                    onClick={() => setIdentityOpen((prev) => !prev)}
                    className="flex min-h-11 w-full items-center justify-between px-4 py-2 text-left text-sm font-medium"
                  >
                    <span>Optional identity details (Aadhaar &amp; PAN)</span>
                    {identityOpen ? (
                      <ChevronUp className="size-4 text-[var(--fg-muted)]" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="size-4 text-[var(--fg-muted)]" aria-hidden="true" />
                    )}
                  </button>
                  {identityOpen ? (
                    <div className="grid gap-4 border-t border-[var(--border)] p-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="ob-aadhaar">Aadhaar number</Label>
                          {aadhaarPopulated ? <LockBadge /> : null}
                        </div>
                        <Input
                          id="ob-aadhaar"
                          autoComplete="off"
                          inputMode="numeric"
                          maxLength={12}
                          value={aadhaarPopulated ? (personal?.aadhaarNo ?? "") : aadhaarDraft}
                          disabled={aadhaarPopulated || !capabilities.sensitiveIdentityEdit}
                          title={
                            !capabilities.sensitiveIdentityEdit
                              ? "Coming soon"
                              : aadhaarPopulated
                                ? LOCK_TOOLTIP
                                : undefined
                          }
                          placeholder={
                            !capabilities.sensitiveIdentityEdit
                              ? "Coming soon (read-only)"
                              : "12 digits (starts 2–9)"
                          }
                          onChange={(e) => setAadhaarDraft(e.target.value)}
                        />
                        {personalErrors.aadhaarNo ? (
                          <p className="text-xs text-[var(--danger)]">{personalErrors.aadhaarNo}</p>
                        ) : null}
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="ob-pan">PAN number</Label>
                          {panPopulated ? <LockBadge /> : null}
                        </div>
                        <Input
                          id="ob-pan"
                          autoComplete="off"
                          maxLength={10}
                          value={panPopulated ? (personal?.panNo ?? "") : panDraft}
                          disabled={panPopulated || !capabilities.sensitiveIdentityEdit}
                          title={
                            !capabilities.sensitiveIdentityEdit
                              ? "Coming soon"
                              : panPopulated
                                ? LOCK_TOOLTIP
                                : undefined
                          }
                          placeholder={
                            !capabilities.sensitiveIdentityEdit
                              ? "Coming soon (read-only)"
                              : "ABCDE1234F"
                          }
                          onChange={(e) => setPanDraft(e.target.value.toUpperCase())}
                        />
                        {personalErrors.panNo ? (
                          <p className="text-xs text-[var(--danger)]">{personalErrors.panNo}</p>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="flex justify-end pt-2">
                  <Button type="submit" loading={savePersonal.isPending}>
                    Save and continue
                  </Button>
                </div>
              </form>
            </Card>
          ) : null}

          {step === 1 ? (
            <Card className="p-6">
              <form onSubmit={handleAcademicSubmit} className="space-y-5" noValidate>
                <div className="grid gap-4 sm:grid-cols-2">
                  {programPopulated ? (
                    <>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="ob-degree-ro">Degree</Label>
                          <LockBadge />
                        </div>
                        <Input
                          id="ob-degree-ro"
                          value={`${academic?.degreeName ?? ""} (${academic?.degreeCode ?? ""})`}
                          disabled
                          title={LOCK_TOOLTIP}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="ob-program-ro">Specialization &amp; mode</Label>
                          <LockBadge />
                        </div>
                        <Input
                          id="ob-program-ro"
                          value={`${academic?.specialization ?? ""} · ${academic?.mode ?? ""}`}
                          disabled
                          title={LOCK_TOOLTIP}
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="space-y-1.5">
                        <Label htmlFor="ob-degree">Degree *</Label>
                        <select
                          id="ob-degree"
                          value={selectedDegreeId ?? ""}
                          onChange={(e) => {
                            const val = e.target.value ? Number(e.target.value) : null;
                            setSelectedDegreeId(val);
                            setSelectedProgramId(null);
                          }}
                          className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                        >
                          <option value="">Select degree</option>
                          {degrees.map((d) => (
                            <option key={d.degreeId} value={d.degreeId}>
                              {d.degreeName} ({d.degreeCode})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="ob-program">Program / Specialization *</Label>
                        <select
                          id="ob-program"
                          value={selectedProgramId ?? ""}
                          disabled={!selectedDegreeId || biodataOptionsQuery.isLoading}
                          onChange={(e) =>
                            setSelectedProgramId(e.target.value ? Number(e.target.value) : null)
                          }
                          className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] disabled:opacity-60"
                        >
                          <option value="">Select program</option>
                          {programs.map((p) => (
                            <option key={p.programId} value={p.programId}>
                              {p.specialization || p.courseName || p.degreeName} ({p.mode})
                            </option>
                          ))}
                        </select>
                        {academicErrors.programId ? (
                          <p className="text-xs text-[var(--danger)]">{academicErrors.programId}</p>
                        ) : null}
                      </div>
                    </>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="ob-adm-year">Admission year *</Label>
                      {admPopulated ? <LockBadge /> : null}
                    </div>
                    <Input
                      id="ob-adm-year"
                      inputMode="numeric"
                      value={
                        admPopulated ? String(academic?.admissionYear ?? "") : admissionYearDraft
                      }
                      disabled={admPopulated}
                      title={admPopulated ? LOCK_TOOLTIP : undefined}
                      placeholder="2024"
                      onChange={(e) => setAdmissionYearDraft(e.target.value)}
                    />
                    {academicErrors.admissionYear ? (
                      <p className="text-xs text-[var(--danger)]">{academicErrors.admissionYear}</p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="ob-grad-year">Graduation year *</Label>
                      {gradPopulated ? <LockBadge /> : null}
                    </div>
                    <Input
                      id="ob-grad-year"
                      inputMode="numeric"
                      value={
                        gradPopulated ? String(academic?.graduationYear ?? "") : graduationYearDraft
                      }
                      disabled={gradPopulated}
                      title={gradPopulated ? LOCK_TOOLTIP : undefined}
                      placeholder="2028"
                      onChange={(e) => setGraduationYearDraft(e.target.value)}
                    />
                    {academicErrors.graduationYear ? (
                      <p className="text-xs text-[var(--danger)]">
                        {academicErrors.graduationYear}
                      </p>
                    ) : null}
                  </div>
                </div>

                <fieldset className="space-y-3">
                  <legend className="font-semibold">Academic history</legend>
                  <p className="text-muted-foreground text-sm">
                    These values affect placement eligibility. Enter 0 if none apply, or leave
                    unknown values blank.
                  </p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {(
                      [
                        ["activeBacklogs", "Active backlogs"],
                        ["totalBacklogs", "Total backlogs"],
                        ["educationGapYears", "Education gap in years"],
                      ] as const
                    ).map(([k, label]) => (
                      <label key={k} className="text-sm">
                        {label}
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          disabled={academic?.[k] != null}
                          value={academic?.[k] ?? history[k]}
                          onChange={(e) => updateHistory({ ...history, [k]: e.target.value })}
                        />
                      </label>
                    ))}
                    <label className="text-sm">
                      Lateral entry
                      <select
                        aria-label="Lateral entry"
                        className="border-border bg-surface block min-h-11 w-full rounded-md border px-3"
                        disabled={academic?.lateralEntry != null}
                        value={
                          academic?.lateralEntry == null
                            ? history.lateralEntry
                            : academic.lateralEntry
                              ? "yes"
                              : "no"
                        }
                        onChange={(e) =>
                          updateHistory({ ...history, lateralEntry: e.target.value })
                        }
                      >
                        <option value="">Choose if known</option>
                        <option value="no">No</option>
                        <option value="yes">Yes</option>
                      </select>
                    </label>
                  </div>
                  {academicErrors.history && (
                    <p role="alert" className="text-danger text-sm">
                      {academicErrors.history}
                    </p>
                  )}
                </fieldset>
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label>Semester SGPAs</Label>
                    <span className="text-xs text-[var(--fg-muted)]">
                      0.00 to 10.00 · up to 2 decimals
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {visibleSemesters.length === 0 ? (
                      <p className="col-span-full text-xs text-[var(--fg-muted)]">
                        Save your degree, program, and admission year first — enabled semesters for
                        your batch will appear here automatically.
                      </p>
                    ) : (
                      visibleSemesters.map((sem) => {
                        const existingSgpa = savedSemesterMap.get(sem);
                        const isLocked = toFiniteNumber(existingSgpa) !== null;
                        return (
                          <div key={sem} className="space-y-1">
                            <div className="flex items-center justify-between">
                              <Label htmlFor={`ob-sem-${sem}`} className="text-xs">
                                Sem {sem}
                              </Label>
                              {isLocked ? (
                                <span title={LOCK_TOOLTIP} className="inline-flex">
                                  <Lock
                                    className="size-3 text-[var(--fg-muted)]"
                                    aria-label={LOCK_TOOLTIP}
                                  />
                                </span>
                              ) : null}
                            </div>
                            <Input
                              id={`ob-sem-${sem}`}
                              inputMode="decimal"
                              value={
                                isLocked ? formatDecimal(existingSgpa) : (sgpaDrafts[sem] ?? "")
                              }
                              disabled={isLocked || sem > capabilities.maxSgpaSemester}
                              title={
                                sem > capabilities.maxSgpaSemester
                                  ? "Semester 6+ SGPA weights coming soon"
                                  : isLocked
                                    ? LOCK_TOOLTIP
                                    : undefined
                              }
                              placeholder={
                                sem > capabilities.maxSgpaSemester ? "Coming soon" : "8.50"
                              }
                              onChange={(e) =>
                                setSgpaDrafts((prev) => ({ ...prev, [sem]: e.target.value }))
                              }
                            />
                            {academicErrors[`sgpa_${sem}`] ? (
                              <p className="text-[11px] text-[var(--danger)]">
                                {academicErrors[`sgpa_${sem}`]}
                              </p>
                            ) : null}
                          </div>
                        );
                      })
                    )}
                  </div>
                  {academicErrors.semesterResults ? (
                    <p className="text-xs text-[var(--danger)]" role="alert">
                      {academicErrors.semesterResults}
                    </p>
                  ) : null}
                </div>

                <div className="flex items-center justify-between pt-2">
                  <Button type="button" variant="outline" onClick={() => setManualStep(0)}>
                    Back
                  </Button>
                  <Button type="submit" loading={saveAcademic.isPending}>
                    Save and continue
                  </Button>
                </div>
              </form>
            </Card>
          ) : null}

          {step === 2 ? (
            <Card className="space-y-5 p-6">
              {capabilities.fileManager ? (
                <>
                  <QualificationQuickCard
                    type="CLASS_10"
                    label="Class 10 qualification"
                    existing={class10}
                    onSaved={() => void qualificationsQuery.refetch()}
                  />
                  <QualificationQuickCard
                    type="CLASS_12"
                    label="Class 12 qualification"
                    existing={class12}
                    onSaved={() => void qualificationsQuery.refetch()}
                  />

                  <div className="space-y-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-muted)]/40 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold">
                        Additional qualification (UG / PG / Diploma · optional)
                      </p>
                      <Badge variant="neutral">Optional</Badge>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="ob-other-qual-type" className="text-xs">
                          Qualification type
                        </Label>
                        <select
                          id="ob-other-qual-type"
                          value={otherQualType}
                          onChange={(e) => setOtherQualType(e.target.value as QualificationType)}
                          className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
                        >
                          {otherQualTypes.map((qt) => (
                            <option key={qt} value={qt}>
                              {qt}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="ob-other-qual-title" className="text-xs">
                          Degree / Title
                        </Label>
                        <Input
                          id="ob-other-qual-title"
                          value={otherQualTitle}
                          placeholder="B.Tech CSE / Diploma"
                          onChange={(e) => setOtherQualTitle(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="ob-other-qual-board" className="text-xs">
                          Board / University
                        </Label>
                        <Input
                          id="ob-other-qual-board"
                          value={otherQualBoard}
                          placeholder="University name"
                          onChange={(e) => setOtherQualBoard(e.target.value)}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label htmlFor="ob-other-qual-year" className="text-xs">
                            Passing year
                          </Label>
                          <Input
                            id="ob-other-qual-year"
                            inputMode="numeric"
                            value={otherQualYear}
                            placeholder="2024"
                            onChange={(e) => setOtherQualYear(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="ob-other-qual-pct" className="text-xs">
                            Percentage (%)
                          </Label>
                          <Input
                            id="ob-other-qual-pct"
                            inputMode="decimal"
                            value={otherQualPct}
                            placeholder="82.50"
                            onChange={(e) => setOtherQualPct(e.target.value)}
                          />
                        </div>
                      </div>
                    </div>
                    <SchoolFields value={otherDetails} set={setOtherDetails} />
                    <FileDropzone
                      file={otherQualFile}
                      onFileChange={setOtherQualFile}
                      maxBytes={MAX_RESUME_BYTES}
                      accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                      allowedExtensions={[".pdf", ".png", ".jpg", ".jpeg"]}
                      invalidTypeMessage="Upload a PDF, PNG, or JPG file."
                      label="Attach marksheet / degree certificate (PDF/JPG/PNG, max 2 MB)"
                      disabled={uploadFile.isPending || saveQualification.isPending}
                    />
                    {otherQualError ? (
                      <p className="text-xs text-[var(--danger)]" role="alert">
                        {otherQualError}
                      </p>
                    ) : null}
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        loading={uploadFile.isPending || saveQualification.isPending}
                        onClick={async () => {
                          setOtherQualError(null);
                          if (!otherQualFile) {
                            setOtherQualError("Attach supporting document first");
                            return;
                          }
                          try {
                            const uploaded = await uploadFile.mutateAsync(otherQualFile);
                            await saveQualification.mutateAsync({
                              ...otherDetails,
                              qualificationType: otherQualType,
                              qualificationTitle: otherQualTitle.trim() || undefined,
                              boardOrUniversity: otherQualBoard.trim() || undefined,
                              passingYear: otherQualYear.trim() ? Number(otherQualYear) : undefined,
                              percentage: otherQualPct.trim() ? Number(otherQualPct) : undefined,
                              fileIds: [uploaded.fileId],
                            });
                            setOtherDetails({});
                            setOtherQualFile(null);
                            setOtherQualTitle("");
                            setOtherQualBoard("");
                            setOtherQualYear("");
                            setOtherQualPct("");
                            toast.success(`${otherQualType} qualification added`);
                            void qualificationsQuery.refetch();
                          } catch (err) {
                            setOtherQualError(
                              isApiError(err) ? err.message : "Could not save qualification",
                            );
                          }
                        }}
                      >
                        Add {otherQualType} qualification
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-muted)]/40 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold">Resume (PDF)</p>
                      {resumes.length > 0 ? (
                        <Badge variant="success">{resumes.length} uploaded</Badge>
                      ) : (
                        <Badge variant="neutral">Pending</Badge>
                      )}
                    </div>
                    {resumes.length > 0 ? (
                      <p className="text-xs text-[var(--fg-muted)]">
                        Latest: {resumes[0]?.fileName}
                      </p>
                    ) : null}
                    <FileDropzone
                      file={resumeFile}
                      onFileChange={setResumeFile}
                      maxBytes={MAX_RESUME_BYTES}
                      label="Attach PDF resume (max 2 MB)"
                      disabled={uploadFile.isPending || saveResume.isPending}
                    />
                    {resumeError ? (
                      <p className="text-xs text-[var(--danger)]" role="alert">
                        {resumeError}
                      </p>
                    ) : null}
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!resumeFile}
                        loading={uploadFile.isPending || saveResume.isPending}
                        onClick={handleResumeUpload}
                      >
                        Upload resume
                      </Button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex items-start gap-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-muted)]/40 p-5">
                  <Info
                    className="mt-0.5 size-5 shrink-0 text-[var(--accent)]"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <p className="font-semibold">Document upload is coming soon</p>
                    <p className="text-sm text-[var(--fg-muted)]">
                      Finish adding your Class 10 marksheet, Class 12 marksheet, and resume later
                      from your profile once File Manager opens.
                    </p>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <Button type="button" variant="outline" onClick={() => setManualStep(1)}>
                  Back
                </Button>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      /* eslint-disable-next-line @next/next/no-location-assign-relative-destination */
                      window.location.assign("/home");
                    }}
                  >
                    Finish later
                  </Button>
                  <Button
                    type="button"
                    disabled={capabilities.fileManager && !docsReady}
                    onClick={() => {
                      toast.success("Welcome to MUJ ATLANTIC!");
                      /* eslint-disable-next-line @next/next/no-location-assign-relative-destination */
                      window.location.assign("/home");
                    }}
                  >
                    Complete onboarding
                  </Button>
                </div>
              </div>
            </Card>
          ) : null}
        </motion.div>
      </main>

      <ConfirmDialog
        open={exitConfirmOpen}
        onOpenChange={setExitConfirmOpen}
        title="Sign out now?"
        description="Any fields you already saved remain on your profile. Once your profile reaches 50%, you can finish the remaining steps from your dashboard."
        confirmLabel="Sign out"
        onConfirm={async () => {
          await logout.mutateAsync();
          router.push("/login");
          router.refresh();
        }}
        loading={logout.isPending}
      />
    </div>
  );
}
