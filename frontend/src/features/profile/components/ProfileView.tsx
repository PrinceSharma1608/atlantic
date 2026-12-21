"use client";

import { useState } from "react";
import { Calendar, GraduationCap, Lock, ShieldCheck } from "lucide-react";
import { CompletenessRing } from "@/components/domain/CompletenessRing";
import { StatusBadge } from "@/components/domain/StatusBadge";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { toast } from "@/components/feedback/toaster";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useAcademicDetailsQuery,
  useCyclesQuery,
  useDegreesQuery,
  usePersonalDetailsQuery,
  useProgramsQuery,
  useQualificationsQuery,
  useResumesQuery,
  useSaveAcademicDetailsMutation,
  useSavePersonalDetailsMutation,
} from "@/features/profile/hooks/use-profile";
import { ResumeSection } from "@/features/resumes/components/ResumeSection";
import { isApiError } from "@/lib/api/errors";
import { computeProfileCompleteness } from "@/lib/biodata/completeness";
import { capabilities } from "@/lib/config/capabilities";
import { getSemesterCountForDegree } from "@/lib/config/semester-slots";
import { formatDate } from "@/lib/utils/date";
import { formatDecimal, toFiniteNumber } from "@/lib/utils/format";
import { isFieldPopulated, isMaskedIdentityValue, pickNullOnlyPayload } from "@/lib/utils/null-only";
import {
  aadhaarValidator,
  dobValidator,
  genderValidator,
  indianPhoneValidator,
  nameValidator,
  panValidator,
  personalEmailValidator,
  sgpaValidator,
  yearValidator,
} from "@/lib/validation/schemas";
import { deriveProfileStatus } from "@/types/domain";
import { CorrectionRequestDialog } from "./CorrectionRequestDialog";
import { QualificationsSection } from "./QualificationsSection";

const LOCK_TOOLTIP = "Set already. Contact the placement cell to correct.";

function LockedChip() {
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

/** Sprint 02 student profile screen with NULL-only locking, read-only official academics, qualifications & resumes. */
export function ProfileView() {
  const personalQuery = usePersonalDetailsQuery();
  const academicQuery = useAcademicDetailsQuery();
  const qualsQuery = useQualificationsQuery();
  const resumesQuery = useResumesQuery();
  const degreesQuery = useDegreesQuery();
  const cyclesQuery = useCyclesQuery();

  const savePersonal = useSavePersonalDetailsMutation();
  const saveAcademic = useSaveAcademicDetailsMutation();

  const personal = personalQuery.data;
  const academic = academicQuery.data;
  const qualifications = qualsQuery.data ?? [];
  const resumes = resumesQuery.data ?? [];
  const degrees = degreesQuery.data ?? [];

  const [selectedDegreeId, setSelectedDegreeId] = useState<number | null>(null);
  const [selectedProgramId, setSelectedProgramId] = useState<number | null>(null);
  const activeDegreeId = academic?.degreeId ?? selectedDegreeId;
  const programsQuery = useProgramsQuery(activeDegreeId);
  const programs = programsQuery.data ?? [];

  // Personal drafts (contact fields editable anytime; identity fields NULL-only)
  const [nameDraft, setNameDraft] = useState("");
  const [personalEmailDraft, setPersonalEmailDraft] = useState<string | null>(null);
  const [phoneDraft, setPhoneDraft] = useState<string | null>(null);
  const [whatsappDraft, setWhatsappDraft] = useState<string | null>(null);
  const [sameAsPhone, setSameAsPhone] = useState(false);
  const [dobDraft, setDobDraft] = useState("");
  const [genderDraft, setGenderDraft] = useState("");
  const [aadhaarDraft, setAadhaarDraft] = useState("");
  const [panDraft, setPanDraft] = useState("");
  const [personalErrors, setPersonalErrors] = useState<Record<string, string>>({});

  // NULL-only draft states for academic fields
  const [admYearDraft, setAdmYearDraft] = useState("");
  const [gradYearDraft, setGradYearDraft] = useState("");
  const [lateralEntryDraft, setLateralEntryDraft] = useState<"" | "yes" | "no">("");
  const [gapYearsDraft, setGapYearsDraft] = useState("");
  const [activeBacklogsDraft, setActiveBacklogsDraft] = useState("");
  const [totalBacklogsDraft, setTotalBacklogsDraft] = useState("");
  const [sgpaDrafts, setSgpaDrafts] = useState<Record<number, string>>({});
  const [academicErrors, setAcademicErrors] = useState<Record<string, string>>({});

  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionField, setCorrectionField] = useState("Academic performance");

  const completeness = computeProfileCompleteness({
    personal,
    academic,
    qualifications,
    resumes,
    fileManagerReady: capabilities.fileManager,
  });

  const activeDegreeCode =
    academic?.degreeCode ??
    degrees.find((d) => d.degreeId === activeDegreeId)?.degreeCode ??
    null;
  const semesterCount = getSemesterCountForDegree(activeDegreeCode);

  const savedSemesterMap = new Map<number, number | string | null>();
  for (const row of academic?.semesterResults ?? []) {
    savedSemesterMap.set(row.semester, row.sgpa);
  }

  const handleSavePersonal = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    const nameLocked = isFieldPopulated(personal?.name) && personal?.name !== "";
    const dobLocked = isFieldPopulated(personal?.dateOfBirth) && personal?.dateOfBirth !== "";
    const genderLocked = isFieldPopulated(personal?.gender) && personal?.gender !== "";
    const aadhaarLocked =
      isFieldPopulated(personal?.aadhaarNo) || isMaskedIdentityValue(personal?.aadhaarNo);
    const panLocked =
      isFieldPopulated(personal?.panNo) || isMaskedIdentityValue(personal?.panNo);

    const emailVal = (personalEmailDraft ?? personal?.personalEmail ?? "").trim();
    const phoneVal = (phoneDraft ?? personal?.phoneNo ?? "").trim();
    const effectiveWhatsapp = sameAsPhone
      ? phoneVal
      : (whatsappDraft ?? personal?.whatsappNo ?? "").trim();

    if (!nameLocked && nameDraft.trim()) {
      const check = nameValidator.safeParse(nameDraft);
      if (!check.success) nextErrors.name = check.error.issues[0]?.message ?? "Invalid";
    }
    if (emailVal && emailVal !== (personal?.personalEmail ?? "")) {
      const check = personalEmailValidator.safeParse(emailVal);
      if (!check.success) nextErrors.personalEmail = check.error.issues[0]?.message ?? "Invalid";
    }
    if (phoneVal && phoneVal !== (personal?.phoneNo ?? "")) {
      const check = indianPhoneValidator.safeParse(phoneVal);
      if (!check.success) nextErrors.phoneNo = check.error.issues[0]?.message ?? "Invalid";
    }
    if (effectiveWhatsapp && effectiveWhatsapp !== (personal?.whatsappNo ?? "")) {
      const check = indianPhoneValidator.safeParse(effectiveWhatsapp);
      if (!check.success) nextErrors.whatsappNo = check.error.issues[0]?.message ?? "Invalid";
    }
    if (!dobLocked && dobDraft.trim()) {
      const check = dobValidator.safeParse(dobDraft);
      if (!check.success) nextErrors.dateOfBirth = check.error.issues[0]?.message ?? "Invalid";
    }
    if (!genderLocked && genderDraft) {
      const check = genderValidator.safeParse(genderDraft);
      if (!check.success) nextErrors.gender = check.error.issues[0]?.message ?? "Invalid";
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

    const nullOnlyPart = pickNullOnlyPayload(
      personal,
      {
        name: nameLocked || !nameDraft.trim() ? undefined : nameDraft.trim(),
        dateOfBirth: dobLocked || !dobDraft.trim() ? undefined : dobDraft.trim(),
        gender: genderLocked || !genderDraft ? undefined : genderDraft,
        aadhaarNo:
          aadhaarLocked || !aadhaarDraft.trim() || isMaskedIdentityValue(aadhaarDraft)
            ? undefined
            : aadhaarDraft.trim(),
        panNo:
          panLocked || !panDraft.trim() || isMaskedIdentityValue(panDraft)
            ? undefined
            : panDraft.trim().toUpperCase(),
      },
      ["name", "dateOfBirth", "gender", "aadhaarNo", "panNo"] as const,
    );

    const payload = {
      ...nullOnlyPart,
      ...(emailVal && emailVal !== (personal?.personalEmail ?? "")
        ? { personalEmail: emailVal }
        : {}),
      ...(phoneVal && phoneVal !== (personal?.phoneNo ?? "") ? { phoneNo: phoneVal } : {}),
      ...(effectiveWhatsapp && effectiveWhatsapp !== (personal?.whatsappNo ?? "")
        ? { whatsappNo: effectiveWhatsapp }
        : {}),
    };

    if (Object.keys(payload).length === 0) {
      toast.info("Nothing new to save");
      return;
    }

    try {
      const res = await savePersonal.mutateAsync(payload);
      if (res.updatedFields.length === 0) {
        toast.info("Nothing new to save");
      } else {
        toast.success("Personal details saved");
      }
      setNameDraft("");
      setPersonalEmailDraft(null);
      setPhoneDraft(null);
      setWhatsappDraft(null);
      setSameAsPhone(false);
      setDobDraft("");
      setGenderDraft("");
      setAadhaarDraft("");
      setPanDraft("");
    } catch (error) {
      if (isApiError(error)) {
        const mapped: Record<string, string> = {};
        for (const [k, msgs] of Object.entries(error.fields ?? {})) {
          if (msgs[0]) mapped[k] = msgs[0];
        }
        setPersonalErrors(mapped);
        if (Object.keys(mapped).length === 0) {
          toast.error("Could not save personal details", {
            description: error.message,
            requestId: error.requestId,
          });
        }
      } else {
        toast.error("Could not save personal details");
      }
    }
  };

  const handleSaveAcademic = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    const programLocked = isFieldPopulated(academic?.programId);
    const admLocked = isFieldPopulated(academic?.admissionYear);
    const gradLocked = isFieldPopulated(academic?.graduationYear);
    const lateralLocked = isFieldPopulated(academic?.lateralEntry);
    const gapLocked = isFieldPopulated(academic?.educationGapYears);
    const activeBlLocked = isFieldPopulated(academic?.activeBacklogs);
    const totalBlLocked = isFieldPopulated(academic?.totalBacklogs);

    const effectiveAdm = admLocked
      ? academic?.admissionYear
      : admYearDraft.trim()
        ? Number(admYearDraft.trim())
        : null;
    if (!admLocked && admYearDraft.trim()) {
      const check = yearValidator.safeParse(admYearDraft);
      if (!check.success) nextErrors.admissionYear = check.error.issues[0]?.message ?? "Invalid";
    }

    const effectiveGrad = gradLocked
      ? academic?.graduationYear
      : gradYearDraft.trim()
        ? Number(gradYearDraft.trim())
        : null;
    if (!gradLocked && gradYearDraft.trim()) {
      const check = yearValidator.safeParse(gradYearDraft);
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

    const newSemesters: Array<{ semester: number; sgpa: number }> = [];
    for (let sem = 1; sem <= semesterCount; sem += 1) {
      if (toFiniteNumber(savedSemesterMap.get(sem)) !== null) continue;
      const raw = (sgpaDrafts[sem] ?? "").trim();
      if (!raw) continue;
      const check = sgpaValidator.safeParse(raw);
      if (!check.success) {
        nextErrors[`sgpa_${sem}`] = check.error.issues[0]?.message ?? "Invalid SGPA";
      } else {
        newSemesters.push({ semester: sem, sgpa: Number(raw) });
      }
    }

    const effActiveBl = activeBlLocked
      ? academic?.activeBacklogs
      : activeBacklogsDraft.trim()
        ? Number(activeBacklogsDraft.trim())
        : null;
    const effTotalBl = totalBlLocked
      ? academic?.totalBacklogs
      : totalBacklogsDraft.trim()
        ? Number(totalBacklogsDraft.trim())
        : null;

    if (!gapLocked && gapYearsDraft.trim()) {
      const n = Number(gapYearsDraft.trim());
      if (!Number.isInteger(n) || n < 0) {
        nextErrors.educationGapYears = "Enter a whole number (0 or greater)";
      }
    }
    if (!activeBlLocked && activeBacklogsDraft.trim()) {
      const n = Number(activeBacklogsDraft.trim());
      if (!Number.isInteger(n) || n < 0) {
        nextErrors.activeBacklogs = "Enter a whole number (0 or greater)";
      }
    }
    if (!totalBlLocked && totalBacklogsDraft.trim()) {
      const n = Number(totalBacklogsDraft.trim());
      if (!Number.isInteger(n) || n < 0) {
        nextErrors.totalBacklogs = "Enter a whole number (0 or greater)";
      }
    }
    if (
      typeof effActiveBl === "number" &&
      typeof effTotalBl === "number" &&
      effActiveBl > effTotalBl
    ) {
      nextErrors.activeBacklogs = "Active backlogs cannot exceed total backlogs";
    }

    if (Object.keys(nextErrors).length > 0) {
      setAcademicErrors(nextErrors);
      return;
    }
    setAcademicErrors({});

    const payload = {
      ...(programLocked || !selectedProgramId ? {} : { programId: selectedProgramId }),
      ...(admLocked || !admYearDraft.trim() ? {} : { admissionYear: Number(admYearDraft.trim()) }),
      ...(gradLocked || !gradYearDraft.trim()
        ? {}
        : { graduationYear: Number(gradYearDraft.trim()) }),
      ...(lateralLocked || !lateralEntryDraft
        ? {}
        : { lateralEntry: lateralEntryDraft === "yes" }),
      ...(gapLocked || !gapYearsDraft.trim()
        ? {}
        : { educationGapYears: Number(gapYearsDraft.trim()) }),
      ...(activeBlLocked || !activeBacklogsDraft.trim()
        ? {}
        : { activeBacklogs: Number(activeBacklogsDraft.trim()) }),
      ...(totalBlLocked || !totalBacklogsDraft.trim()
        ? {}
        : { totalBacklogs: Number(totalBacklogsDraft.trim()) }),
      ...(newSemesters.length > 0 ? { semesterResults: newSemesters } : {}),
    };

    if (Object.keys(payload).length === 0) {
      toast.info("Nothing new to save");
      return;
    }

    try {
      const res = await saveAcademic.mutateAsync(payload);
      if (res.updatedFields.length === 0 && res.insertedSemesters.length === 0) {
        toast.info("Nothing new to save");
      } else {
        toast.success("Academic details saved");
      }
      setAdmYearDraft("");
      setGradYearDraft("");
      setSgpaDrafts({});
    } catch (error) {
      if (isApiError(error)) {
        const mapped: Record<string, string> = {};
        for (const [k, msgs] of Object.entries(error.fields ?? {})) {
          if (msgs[0]) mapped[k] = msgs[0];
        }
        setAcademicErrors(mapped);
        if (Object.keys(mapped).length === 0) {
          toast.error("Could not save academic details", {
            description: error.message,
            requestId: error.requestId,
          });
        }
      } else {
        toast.error("Could not save academic details");
      }
    }
  };

  if (personalQuery.isPending || academicQuery.isPending) {
    return (
      <div className="space-y-6">
        <PageHeader title="Profile" description="Loading your student record…" />
        <CardListSkeleton rows={4} />
      </div>
    );
  }

  if (personalQuery.isError || academicQuery.isError) {
    const err = personalQuery.error ?? academicQuery.error;
    return (
      <div className="space-y-6">
        <PageHeader title="Profile" description="Student profile & biodata" />
        <ErrorState
          message="Could not load your biodata."
          requestId={isApiError(err) ? err.requestId : undefined}
          onRetry={() => {
            void personalQuery.refetch();
            void academicQuery.refetch();
          }}
        />
      </div>
    );
  }

  const profileStatus = deriveProfileStatus(academic);

  const anchorItems = [
    { id: "personal", label: "Personal" },
    { id: "academics", label: "Academics" },
    { id: "semesters", label: "Semesters" },
    { id: "qualifications", label: "Qualifications" },
    { id: "resumes", label: "Resumes" },
    ...(capabilities.mockModules ? [{ id: "cycles", label: "Cycles" }] : []),
  ];

  const nameLocked = isFieldPopulated(personal?.name) && personal?.name !== "";
  const dobLocked = isFieldPopulated(personal?.dateOfBirth) && personal?.dateOfBirth !== "";
  const genderLocked = isFieldPopulated(personal?.gender) && personal?.gender !== "";
  const aadhaarLocked =
    isFieldPopulated(personal?.aadhaarNo) || isMaskedIdentityValue(personal?.aadhaarNo);
  const panLocked = isFieldPopulated(personal?.panNo) || isMaskedIdentityValue(personal?.panNo);

  const programLocked = isFieldPopulated(academic?.programId);
  const admLocked = isFieldPopulated(academic?.admissionYear);
  const gradLocked = isFieldPopulated(academic?.graduationYear);
  const lateralLocked = isFieldPopulated(academic?.lateralEntry);
  const gapLocked = isFieldPopulated(academic?.educationGapYears);
  const activeBlLocked = isFieldPopulated(academic?.activeBacklogs);
  const totalBlLocked = isFieldPopulated(academic?.totalBacklogs);

  return (
    <div className="space-y-6">
      <PageHeader
        title={personal?.name?.trim() || "Student Profile"}
        description={`${personal?.regNo ?? ""} · ${personal?.email ?? ""}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={profileStatus} />
            {academic?.verifiedAt ? (
              <span className="text-xs text-[var(--fg-muted)]">
                Verified {formatDate(academic.verifiedAt)}
              </span>
            ) : null}
          </div>
        }
      />

      {/* Profile completeness summary */}
      <Card>
        <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <CompletenessRing percent={completeness.percent} />
            <div>
              <p className="text-base font-semibold">
                {completeness.completedCount} of {completeness.totalCount} mandatory items complete
              </p>
              <p className="text-sm text-[var(--fg-muted)]">
                Populated fields lock automatically. Contact the placement cell for corrections.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setCorrectionField("Student profile");
              setCorrectionOpen(true);
            }}
          >
            Request correction
          </Button>
        </CardContent>
      </Card>

      {/* Quick section jump links */}
      <nav aria-label="Profile sections" className="flex flex-wrap gap-2">
        {anchorItems.map((item) => (
          <a
            key={item.id}
            href={`#${item.id}`}
            className="inline-flex min-h-9 items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--fg-muted)] transition-colors hover:border-[var(--accent)] hover:text-[var(--fg)]"
          >
            {item.label}
          </a>
        ))}
      </nav>

      {/* Personal details */}
      <Card id="personal">
        <CardHeader>
          <CardTitle>Personal details</CardTitle>
          <CardDescription>
            Fields marked with a lock are already saved. Only blank fields can be filled here.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSavePersonal} className="space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="pf-regno">Registration number</Label>
                  <LockedChip />
                </div>
                <Input id="pf-regno" value={personal?.regNo ?? ""} disabled title={LOCK_TOOLTIP} />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="pf-official-email">University email</Label>
                  <LockedChip />
                </div>
                <Input
                  id="pf-official-email"
                  value={personal?.email ?? ""}
                  disabled
                  title={LOCK_TOOLTIP}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="pf-name">Full name</Label>
                  {nameLocked ? <LockedChip /> : null}
                </div>
                <Input
                  id="pf-name"
                  value={nameLocked ? (personal?.name ?? "") : nameDraft}
                  disabled={nameLocked}
                  title={nameLocked ? LOCK_TOOLTIP : undefined}
                  placeholder="Enter full name"
                  onChange={(e) => setNameDraft(e.target.value)}
                />
                {personalErrors.name ? (
                  <p className="text-xs text-[var(--danger)]">{personalErrors.name}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="pf-personal-email">Personal email</Label>
                </div>
                <Input
                  id="pf-personal-email"
                  type="email"
                  value={personalEmailDraft ?? personal?.personalEmail ?? ""}
                  placeholder="name@gmail.com"
                  onChange={(e) => setPersonalEmailDraft(e.target.value)}
                />
                {personalErrors.personalEmail ? (
                  <p className="text-xs text-[var(--danger)]">{personalErrors.personalEmail}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="pf-phone">Mobile number</Label>
                </div>
                <Input
                  id="pf-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={phoneDraft ?? personal?.phoneNo ?? ""}
                  placeholder="9876543210"
                  onChange={(e) => setPhoneDraft(e.target.value)}
                />
                {personalErrors.phoneNo ? (
                  <p className="text-xs text-[var(--danger)]">{personalErrors.phoneNo}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="pf-whatsapp">WhatsApp number</Label>
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs text-[var(--fg-muted)]">
                    <input
                      type="checkbox"
                      checked={sameAsPhone}
                      onChange={(e) => {
                        setSameAsPhone(e.target.checked);
                        if (e.target.checked) {
                          setWhatsappDraft(phoneDraft ?? personal?.phoneNo ?? "");
                        }
                      }}
                      className="size-3.5 accent-[var(--accent)]"
                    />
                    Same as phone
                  </label>
                </div>
                <Input
                  id="pf-whatsapp"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={
                    sameAsPhone
                      ? (phoneDraft ?? personal?.phoneNo ?? "")
                      : (whatsappDraft ?? personal?.whatsappNo ?? "")
                  }
                  disabled={sameAsPhone}
                  placeholder="9876543210"
                  onChange={(e) => setWhatsappDraft(e.target.value)}
                />
                {personalErrors.whatsappNo ? (
                  <p className="text-xs text-[var(--danger)]">{personalErrors.whatsappNo}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="pf-dob">Date of birth</Label>
                  {dobLocked ? <LockedChip /> : null}
                </div>
                <Input
                  id="pf-dob"
                  type="date"
                  value={dobLocked ? (personal?.dateOfBirth ?? "") : dobDraft}
                  disabled={dobLocked}
                  title={dobLocked ? LOCK_TOOLTIP : undefined}
                  onChange={(e) => setDobDraft(e.target.value)}
                />
                {personalErrors.dateOfBirth ? (
                  <p className="text-xs text-[var(--danger)]">{personalErrors.dateOfBirth}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="pf-gender">Gender</Label>
                  {genderLocked ? <LockedChip /> : null}
                </div>
                <select
                  id="pf-gender"
                  value={genderLocked ? (personal?.gender ?? "") : genderDraft}
                  disabled={genderLocked}
                  title={genderLocked ? LOCK_TOOLTIP : undefined}
                  onChange={(e) => setGenderDraft(e.target.value)}
                  className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)] disabled:cursor-not-allowed disabled:opacity-70"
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
                  <Label htmlFor="pf-aadhaar">Aadhaar number</Label>
                  {aadhaarLocked ? <LockedChip /> : null}
                </div>
                <Input
                  id="pf-aadhaar"
                  autoComplete="off"
                  inputMode="numeric"
                  maxLength={12}
                  value={aadhaarLocked ? (personal?.aadhaarNo ?? "") : aadhaarDraft}
                  disabled={aadhaarLocked || !capabilities.sensitiveIdentityEdit}
                  title={
                    !capabilities.sensitiveIdentityEdit
                      ? "Coming soon"
                      : aadhaarLocked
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
                  <Label htmlFor="pf-pan">PAN number</Label>
                  {panLocked ? <LockedChip /> : null}
                </div>
                <Input
                  id="pf-pan"
                  autoComplete="off"
                  maxLength={10}
                  value={panLocked ? (personal?.panNo ?? "") : panDraft}
                  disabled={panLocked || !capabilities.sensitiveIdentityEdit}
                  title={
                    !capabilities.sensitiveIdentityEdit
                      ? "Coming soon"
                      : panLocked
                        ? LOCK_TOOLTIP
                        : undefined
                  }
                  placeholder={
                    !capabilities.sensitiveIdentityEdit ? "Coming soon (read-only)" : "ABCDE1234F"
                  }
                  onChange={(e) => setPanDraft(e.target.value.toUpperCase())}
                />
                {personalErrors.panNo ? (
                  <p className="text-xs text-[var(--danger)]">{personalErrors.panNo}</p>
                ) : null}
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" loading={savePersonal.isPending}>
                Save personal details
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Academic summary + semester SGPAs */}
      <Card id="academics">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <GraduationCap className="size-5 text-[var(--accent)]" aria-hidden="true" />
              Academic record
            </CardTitle>
            <CardDescription>
              CGPA, backlog counts, lateral entry, gap years, and verification are maintained by the
              Placement Cell.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setCorrectionField("Academic performance");
              setCorrectionOpen(true);
            }}
          >
            Request correction
          </Button>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Official read-only metrics */}
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3">
              <p className="text-xs text-[var(--fg-muted)]">Official CGPA</p>
              <p className="mt-1 text-lg font-bold tabular-nums">
                {toFiniteNumber(academic?.cgpa) !== null
                  ? formatDecimal(academic?.cgpa)
                  : "Awaiting official calculation"}
              </p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3">
              <p className="text-xs text-[var(--fg-muted)]">Active / Total backlogs</p>
              <p className="mt-1 text-lg font-bold tabular-nums">
                {academic?.activeBacklogs ?? 0} / {academic?.totalBacklogs ?? 0}
              </p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3">
              <p className="text-xs text-[var(--fg-muted)]">Lateral entry</p>
              <p className="mt-1 text-lg font-bold">{academic?.lateralEntry ? "Yes" : "No"}</p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3">
              <p className="text-xs text-[var(--fg-muted)]">Education gap</p>
              <p className="mt-1 text-lg font-bold tabular-nums">
                {academic?.educationGapYears ?? 0} yr(s)
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveAcademic} className="space-y-5" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              {programLocked ? (
                <>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="pf-degree-ro">Degree</Label>
                      <LockedChip />
                    </div>
                    <Input
                      id="pf-degree-ro"
                      value={`${academic?.degreeName ?? ""} (${academic?.degreeCode ?? ""})`}
                      disabled
                      title={LOCK_TOOLTIP}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="pf-program-ro">Specialization &amp; mode</Label>
                      <LockedChip />
                    </div>
                    <Input
                      id="pf-program-ro"
                      value={`${academic?.specialization ?? ""} · ${academic?.mode ?? ""}`}
                      disabled
                      title={LOCK_TOOLTIP}
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="pf-degree">Degree</Label>
                    <select
                      id="pf-degree"
                      value={selectedDegreeId ?? ""}
                      onChange={(e) => {
                        setSelectedDegreeId(e.target.value ? Number(e.target.value) : null);
                        setSelectedProgramId(null);
                      }}
                      className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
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
                    <Label htmlFor="pf-program">Program / Specialization</Label>
                    <select
                      id="pf-program"
                      value={selectedProgramId ?? ""}
                      disabled={!selectedDegreeId || programsQuery.isLoading}
                      onChange={(e) =>
                        setSelectedProgramId(e.target.value ? Number(e.target.value) : null)
                      }
                      className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)] disabled:opacity-60"
                    >
                      <option value="">Select program</option>
                      {programs.map((p) => (
                        <option key={p.programId} value={p.programId}>
                          {p.specialization || p.courseName || p.degreeName} ({p.mode})
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="pf-adm-year">Admission year</Label>
                  {admLocked ? <LockedChip /> : null}
                </div>
                <Input
                  id="pf-adm-year"
                  inputMode="numeric"
                  value={admLocked ? String(academic?.admissionYear ?? "") : admYearDraft}
                  disabled={admLocked}
                  title={admLocked ? LOCK_TOOLTIP : undefined}
                  placeholder="2024"
                  onChange={(e) => setAdmYearDraft(e.target.value)}
                />
                {academicErrors.admissionYear ? (
                  <p className="text-xs text-[var(--danger)]">{academicErrors.admissionYear}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="pf-grad-year">Graduation year</Label>
                  {gradLocked ? <LockedChip /> : null}
                </div>
                <Input
                  id="pf-grad-year"
                  inputMode="numeric"
                  value={gradLocked ? String(academic?.graduationYear ?? "") : gradYearDraft}
                  disabled={gradLocked}
                  title={gradLocked ? LOCK_TOOLTIP : undefined}
                  placeholder="2028"
                  onChange={(e) => setGradYearDraft(e.target.value)}
                />
                {academicErrors.graduationYear ? (
                  <p className="text-xs text-[var(--danger)]">{academicErrors.graduationYear}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="pf-lateral">Joined via lateral entry?</Label>
                  {lateralLocked ? <LockedChip /> : null}
                </div>
                <select
                  id="pf-lateral"
                  value={
                    lateralLocked
                      ? academic?.lateralEntry
                        ? "yes"
                        : "no"
                      : lateralEntryDraft
                  }
                  disabled={lateralLocked}
                  title={lateralLocked ? LOCK_TOOLTIP : undefined}
                  onChange={(e) => setLateralEntryDraft(e.target.value as "" | "yes" | "no")}
                  className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)] disabled:opacity-60"
                >
                  <option value="">Select Yes or No</option>
                  <option value="no">No (Regular admission)</option>
                  <option value="yes">Yes (Lateral entry)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="pf-gap-years">Education gap (years)</Label>
                  {gapLocked ? <LockedChip /> : null}
                </div>
                <Input
                  id="pf-gap-years"
                  inputMode="numeric"
                  value={gapLocked ? String(academic?.educationGapYears ?? 0) : gapYearsDraft}
                  disabled={gapLocked}
                  title={gapLocked ? LOCK_TOOLTIP : undefined}
                  placeholder="0"
                  onChange={(e) => setGapYearsDraft(e.target.value)}
                />
                {academicErrors.educationGapYears ? (
                  <p className="text-xs text-[var(--danger)]">{academicErrors.educationGapYears}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="pf-active-bl">Active backlogs</Label>
                  {activeBlLocked ? <LockedChip /> : null}
                </div>
                <Input
                  id="pf-active-bl"
                  inputMode="numeric"
                  value={activeBlLocked ? String(academic?.activeBacklogs ?? 0) : activeBacklogsDraft}
                  disabled={activeBlLocked}
                  title={activeBlLocked ? LOCK_TOOLTIP : undefined}
                  placeholder="0"
                  onChange={(e) => setActiveBacklogsDraft(e.target.value)}
                />
                {academicErrors.activeBacklogs ? (
                  <p className="text-xs text-[var(--danger)]">{academicErrors.activeBacklogs}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="pf-total-bl">Total backlogs (incl. active)</Label>
                  {totalBlLocked ? <LockedChip /> : null}
                </div>
                <Input
                  id="pf-total-bl"
                  inputMode="numeric"
                  value={totalBlLocked ? String(academic?.totalBacklogs ?? 0) : totalBacklogsDraft}
                  disabled={totalBlLocked}
                  title={totalBlLocked ? LOCK_TOOLTIP : undefined}
                  placeholder="0"
                  onChange={(e) => setTotalBacklogsDraft(e.target.value)}
                />
                {academicErrors.totalBacklogs ? (
                  <p className="text-xs text-[var(--danger)]">{academicErrors.totalBacklogs}</p>
                ) : null}
              </div>
            </div>

            <div id="semesters" className="space-y-2 pt-2">
              <div className="flex items-center justify-between">
                <Label>Semester SGPAs</Label>
                <span className="text-xs text-[var(--fg-muted)]">
                  Saved semesters lock automatically
                </span>
              </div>
              <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
                {(academic?.availableSemesters
                  ? Array.from(
                      new Set([
                        ...Array.from(savedSemesterMap.keys()),
                        ...academic.availableSemesters.map((s) => s.semester),
                      ]),
                    )
                      .sort((a, b) => a - b)
                  : Array.from({ length: semesterCount }, (_, i) => i + 1)
                ).map((sem) => {
                  const saved = savedSemesterMap.get(sem);
                  const locked = toFiniteNumber(saved) !== null;
                  const availMeta = academic?.availableSemesters?.find((s) => s.semester === sem);
                  return (
                    <div key={sem} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <Label htmlFor={`pf-sem-${sem}`} className="text-xs">
                          Sem {sem}
                          {availMeta ? ` (${availMeta.credits} cr)` : ""}
                        </Label>
                        {locked ? (
                          <span title={LOCK_TOOLTIP}>
                            <Lock className="size-3 text-[var(--fg-muted)]" aria-label={LOCK_TOOLTIP} />
                          </span>
                        ) : null}
                      </div>
                      <Input
                        id={`pf-sem-${sem}`}
                        inputMode="decimal"
                        value={locked ? formatDecimal(saved) : (sgpaDrafts[sem] ?? "")}
                        disabled={locked || sem > capabilities.maxSgpaSemester}
                        title={
                          sem > capabilities.maxSgpaSemester
                            ? "Semester SGPA weights not configured"
                            : locked
                              ? LOCK_TOOLTIP
                              : undefined
                        }
                        placeholder="8.50"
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
                })}
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" loading={saveAcademic.isPending}>
                Save academic details
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Qualifications */}
      <Card id="qualifications">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-[var(--accent)]" aria-hidden="true" />
            Qualifications &amp; marksheets
          </CardTitle>
          <CardDescription>
            Class 10, Class 12, and any additional academic degrees.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <QualificationsSection />
        </CardContent>
      </Card>

      {/* Resumes */}
      <Card id="resumes">
        <CardHeader>
          <CardTitle>Resumes</CardTitle>
          <CardDescription>Attach PDF resumes for placement drives.</CardDescription>
        </CardHeader>
        <CardContent>
          <ResumeSection />
        </CardContent>
      </Card>

      {/* Mocked Placement Cycles (hidden when mocks are off) */}
      {capabilities.mockModules ? (
        <Card id="cycles">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="size-5 text-[var(--accent)]" aria-hidden="true" />
              Placement cycles
            </CardTitle>
            <CardDescription>Your enrollment across university placement seasons.</CardDescription>
          </CardHeader>
          <CardContent>
            {cyclesQuery.isPending ? (
              <CardListSkeleton rows={1} />
            ) : cyclesQuery.isError ? (
              <ErrorState
                message="Could not load placement cycles."
                onRetry={() => void cyclesQuery.refetch()}
              />
            ) : (
              <div className="space-y-2">
                {(cyclesQuery.data ?? []).map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border)] p-3"
                  >
                    <div>
                      <p className="text-sm font-semibold">{c.name}</p>
                      <p className="text-xs text-[var(--fg-muted)]">
                        {formatDate(c.startDate)} – {formatDate(c.endDate)}
                      </p>
                    </div>
                    <Badge variant={c.enrolled ? "success" : "neutral"}>
                      {c.enrolled ? "Enrolled" : "Not enrolled"}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      <CorrectionRequestDialog
        open={correctionOpen}
        onOpenChange={setCorrectionOpen}
        fieldLabel={correctionField}
      />
    </div>
  );
}
