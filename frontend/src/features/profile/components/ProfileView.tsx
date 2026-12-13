"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@radix-ui/react-accordion";
import { Tooltip, TooltipContent, TooltipTrigger } from "@radix-ui/react-tooltip";
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  Edit3,
  ExternalLink,
  Flag,
  GraduationCap,
  Lock,
  MessageSquareWarning,
  ShieldCheck,
} from "lucide-react";
import { ResponsiveTable, type ResponsiveColumn } from "@/components/data/ResponsiveTable";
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
  useAcademicsQuery,
  useCyclesQuery,
  useProfileCompletenessQuery,
  useProfileQuery,
  useUpdateProfileMutation,
} from "@/features/profile/hooks/use-profile";
import { ResumeSection } from "@/features/resumes/components/ResumeSection";
import { useMediaQuery } from "@/hooks/use-media-query";
import { isApiError } from "@/lib/api/errors";
import { formatDate } from "@/lib/utils/date";
import { formatCgpa } from "@/lib/utils/format";
import { linksSchema, personalDetailsSchema } from "@/lib/validation/schemas";
import { deriveProfileStatus, type Qualification, type SemesterRecord } from "@/types/domain";
import { CorrectionRequestDialog } from "./CorrectionRequestDialog";

type PersonalValues = z.infer<typeof personalDetailsSchema>;
type LinksValues = z.infer<typeof linksSchema>;

const SEMESTER_COLUMNS: ResponsiveColumn<SemesterRecord>[] = [
  {
    key: "semester",
    header: "Semester",
    cell: (row) => <span className="font-semibold tabular-nums">Semester {row.semester}</span>,
  },
  {
    key: "sgpa",
    header: "SGPA",
    cell: (row) => (
      <span className="font-medium tabular-nums">
        {row.sgpa > 0 ? formatCgpa(row.sgpa) : "—"}
      </span>
    ),
  },
];

const ANCHOR_ITEMS = [
  { id: "personal", label: "Personal" },
  { id: "academics", label: "Academics" },
  { id: "semesters", label: "Semesters" },
  { id: "links", label: "Links" },
  { id: "resumes", label: "Resumes" },
  { id: "cycles", label: "Cycles" },
];

function formatQualificationScore(q: Qualification): string {
  if (q.percentage !== null) return `${q.percentage}%`;
  if (q.cgpa !== null) return `${q.cgpa} / ${q.scale ?? 10} CGPA`;
  return "—";
}

function ReadOnlyField({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="min-w-0 space-y-1">
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <span>{label}</span>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={`${label}: Updated by the placement cell`}
              className="inline-flex cursor-help items-center rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </TooltipTrigger>
          <TooltipContent className="z-50 rounded-sm border border-border bg-surface px-2.5 py-1 text-xs font-medium text-foreground shadow-card">
            Updated by the placement cell
          </TooltipContent>
        </Tooltip>
      </div>
      <p
        className="truncate rounded-sm border border-border/80 bg-surface-muted/50 px-3 py-2 text-sm font-medium text-foreground tabular-nums"
        title={String(value)}
      >
        {value}
      </p>
    </div>
  );
}

/** Student profile view aligned with backend Student, Academics, Degree, and Qualification models. */
export function ProfileView() {
  const isDesktop = useMediaQuery("(min-width: 768px)", true);
  const profile = useProfileQuery();
  const academics = useAcademicsQuery();
  const completeness = useProfileCompletenessQuery();
  const cycles = useCyclesQuery();
  const updateProfile = useUpdateProfileMutation();

  const [editingPersonal, setEditingPersonal] = useState(false);
  const [editingLinks, setEditingLinks] = useState(false);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionTarget, setCorrectionTarget] = useState("Academic performance");

  const personalForm = useForm<PersonalValues>({
    resolver: zodResolver(personalDetailsSchema),
    mode: "onBlur",
  });

  const linksForm = useForm<LinksValues>({
    resolver: zodResolver(linksSchema),
    mode: "onBlur",
  });

  useEffect(() => {
    if (!profile.data) return;
    personalForm.reset({
      fullName: profile.data.fullName,
      gender:
        profile.data.gender === "female" ||
        profile.data.gender === "other" ||
        profile.data.gender === "prefer_not_to_say"
          ? profile.data.gender
          : "male",
      phone: profile.data.phone,
      whatsappNumber: profile.data.whatsappNumber,
      dateOfBirth: profile.data.dateOfBirth,
      personalEmail: profile.data.personalEmail,
    });
    linksForm.reset({
      linkedinUrl: profile.data.linkedinUrl,
      githubUrl: profile.data.githubUrl,
      portfolioUrl: profile.data.portfolioUrl,
    });
  }, [profile.data, personalForm, linksForm]);

  const handleSavePersonal = async (values: PersonalValues) => {
    try {
      await updateProfile.mutateAsync(values);
      toast.success("Personal details updated");
      setEditingPersonal(false);
    } catch (error) {
      toast.error("Could not update personal details", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  const handleSaveLinks = async (values: LinksValues) => {
    try {
      await updateProfile.mutateAsync(values);
      toast.success("Profile links updated");
      setEditingLinks(false);
    } catch (error) {
      toast.error("Could not update links", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  const openCorrection = (target: string) => {
    setCorrectionTarget(target);
    setCorrectionOpen(true);
  };

  if (profile.isPending) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="My Profile"
          description="Manage your personal details, academics, and resumes."
        />
        <CardListSkeleton rows={4} />
      </div>
    );
  }

  if (profile.isError) {
    return (
      <div className="space-y-6">
        <PageHeader title="My Profile" />
        <ErrorState
          message={isApiError(profile.error) ? profile.error.message : "Failed to load profile."}
          requestId={isApiError(profile.error) ? profile.error.requestId : undefined}
          onRetry={() => void profile.refetch()}
        />
      </div>
    );
  }

  const p = profile.data;
  const acad = academics.data;
  const profileStatus = deriveProfileStatus(p);

  const personalSectionBody = editingPersonal ? (
    <form onSubmit={personalForm.handleSubmit(handleSavePersonal)} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="prof-fullname">Full name</Label>
          <Input
            id="prof-fullname"
            disabled={p.profileVerified}
            {...personalForm.register("fullName")}
          />
          {personalForm.formState.errors.fullName ? (
            <p role="alert" className="text-xs text-danger">
              {personalForm.formState.errors.fullName.message}
            </p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="prof-gender">Gender</Label>
          <select
            id="prof-gender"
            className="flex min-h-11 w-full rounded-sm border border-border bg-surface px-3.5 py-2 text-[15px] text-foreground"
            {...personalForm.register("gender")}
          >
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="other">Other</option>
            <option value="prefer_not_to_say">Prefer not to say</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="prof-phone">Phone</Label>
          <Input id="prof-phone" inputMode="numeric" {...personalForm.register("phone")} />
          {personalForm.formState.errors.phone ? (
            <p role="alert" className="text-xs text-danger">
              {personalForm.formState.errors.phone.message}
            </p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="prof-whatsapp">WhatsApp</Label>
          <Input
            id="prof-whatsapp"
            inputMode="numeric"
            {...personalForm.register("whatsappNumber")}
          />
          {personalForm.formState.errors.whatsappNumber ? (
            <p role="alert" className="text-xs text-danger">
              {personalForm.formState.errors.whatsappNumber.message}
            </p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="prof-dob">Date of birth</Label>
          <Input id="prof-dob" type="date" {...personalForm.register("dateOfBirth")} />
          {personalForm.formState.errors.dateOfBirth ? (
            <p role="alert" className="text-xs text-danger">
              {personalForm.formState.errors.dateOfBirth.message}
            </p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="prof-personal-email">Personal email (optional)</Label>
          <Input
            id="prof-personal-email"
            type="email"
            {...personalForm.register("personalEmail")}
          />
          {personalForm.formState.errors.personalEmail ? (
            <p role="alert" className="text-xs text-danger">
              {personalForm.formState.errors.personalEmail.message}
            </p>
          ) : null}
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => setEditingPersonal(false)}>
          Cancel
        </Button>
        <Button type="submit" loading={updateProfile.isPending}>
          Save changes
        </Button>
      </div>
    </form>
  ) : (
    <div className="grid gap-4 sm:grid-cols-2">
      <ReadOnlyField label="MUJ Email" value={p.mujEmail} />
      <ReadOnlyField label="Registration Number" value={p.regNo} />
      <div>
        <p className="text-xs font-medium text-muted-foreground">Phone</p>
        <p className="mt-1 text-sm font-medium text-foreground tabular-nums">{p.phone || "—"}</p>
      </div>
      <div>
        <p className="text-xs font-medium text-muted-foreground">WhatsApp</p>
        <p className="mt-1 text-sm font-medium text-foreground tabular-nums">
          {p.whatsappNumber || "—"}
        </p>
      </div>
      <div>
        <p className="text-xs font-medium text-muted-foreground">Date of birth</p>
        <p className="mt-1 text-sm font-medium text-foreground tabular-nums">
          {p.dateOfBirth ? formatDate(p.dateOfBirth) : "—"}
        </p>
      </div>
      <div>
        <p className="text-xs font-medium text-muted-foreground">Gender</p>
        <p className="mt-1 text-sm font-medium text-foreground capitalize">
          {p.gender.replace(/_/g, " ")}
        </p>
      </div>
      <div>
        <p className="text-xs font-medium text-muted-foreground">Personal Email (proposed)</p>
        <p className="mt-1 text-sm font-medium text-foreground">{p.personalEmail || "—"}</p>
      </div>
    </div>
  );

  const academicsSectionBody = (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-border bg-surface-muted/50 px-3.5 py-2.5 text-xs">
        <span className="flex items-center gap-1.5 font-medium text-muted-foreground">
          <Lock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          <span>
            {acad
              ? `Updated for Semester ${acad.updatedForSemester} on ${formatDate(acad.updatedAt)}`
              : "Managed by the Placement Cell"}
          </span>
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => openCorrection("Academic performance & CGPA")}
        >
          <MessageSquareWarning className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Request correction</span>
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <ReadOnlyField label="Degree" value={`${p.degree.code} · ${p.degree.name}`} />
        <ReadOnlyField label="Specialization" value={`${p.specialization} (${p.degree.level})`} />
        <ReadOnlyField label="Study Mode" value={p.mode} />
        <ReadOnlyField label="Current Semester" value={p.currentSemester} />
        <ReadOnlyField label="Admission Year" value={p.admissionYear} />
        <ReadOnlyField label="Graduation Year" value={p.graduationYear} />
      </div>

      {academics.isPending ? (
        <CardListSkeleton rows={1} />
      ) : academics.isError ? (
        <ErrorState
          message="Could not load academic performance."
          onRetry={() => void academics.refetch()}
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <ReadOnlyField label="Current CGPA" value={formatCgpa(academics.data.cgpa)} />
          <ReadOnlyField label="Active Backlogs" value={academics.data.activeBacklogs} />
          <ReadOnlyField label="Total Backlogs" value={academics.data.totalBacklogs} />
          <ReadOnlyField
            label="Lateral Entry"
            value={academics.data.lateralEntry ? "Yes" : "No"}
          />
          <ReadOnlyField
            label="Education Gap"
            value={`${academics.data.educationGapYears} yr`}
          />
        </div>
      )}

      <div className="space-y-2.5">
        <div className="flex items-center gap-2">
          <GraduationCap className="h-4 w-4 text-primary" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-foreground">Prior Qualifications</h3>
        </div>
        {p.qualifications.length === 0 ? (
          <p className="text-xs text-muted-foreground">No prior qualifications recorded.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {p.qualifications.map((q) => (
              <div
                key={q.id}
                className="flex flex-col justify-between gap-2 rounded-sm border border-border bg-surface-muted/30 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold tracking-wide text-foreground uppercase">
                    {q.type} · {q.board}
                  </span>
                  <StatusBadge
                    status={q.verified ? "verified" : "pending"}
                    label={q.verified ? "Verified" : "Pending"}
                  />
                </div>
                <p className="text-xs text-muted-foreground">{q.institution}</p>
                <p className="text-sm font-semibold text-foreground tabular-nums">
                  {formatQualificationScore(q)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  const semestersSectionBody = academics.isPending ? (
    <CardListSkeleton rows={3} />
  ) : academics.isError ? (
    <ErrorState
      message="Could not load semester records."
      onRetry={() => void academics.refetch()}
    />
  ) : (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          Updated for Semester {academics.data.updatedForSemester} on{" "}
          {formatDate(academics.data.updatedAt)}
        </span>
        <button
          type="button"
          onClick={() => openCorrection("Semester SGPA record")}
          className="font-semibold text-primary hover:underline"
        >
          Request correction
        </button>
      </div>
      <ResponsiveTable
        columns={SEMESTER_COLUMNS}
        data={academics.data.semesters.filter((s) => s.sgpa > 0 || s.semester <= p.currentSemester)}
        keyExtractor={(r) => r.semester}
        caption="Semester SGPA records"
      />
    </div>
  );

  const linksSectionBody = editingLinks ? (
    <form onSubmit={linksForm.handleSubmit(handleSaveLinks)} className="space-y-4" noValidate>
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="prof-linkedin">LinkedIn URL</Label>
          <Input
            id="prof-linkedin"
            placeholder="https://linkedin.com/in/..."
            {...linksForm.register("linkedinUrl")}
          />
          {linksForm.formState.errors.linkedinUrl ? (
            <p role="alert" className="text-xs text-danger">
              {linksForm.formState.errors.linkedinUrl.message}
            </p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="prof-github">GitHub URL</Label>
          <Input
            id="prof-github"
            placeholder="https://github.com/..."
            {...linksForm.register("githubUrl")}
          />
          {linksForm.formState.errors.githubUrl ? (
            <p role="alert" className="text-xs text-danger">
              {linksForm.formState.errors.githubUrl.message}
            </p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="prof-portfolio">Portfolio URL</Label>
          <Input
            id="prof-portfolio"
            placeholder="https://..."
            {...linksForm.register("portfolioUrl")}
          />
          {linksForm.formState.errors.portfolioUrl ? (
            <p role="alert" className="text-xs text-danger">
              {linksForm.formState.errors.portfolioUrl.message}
            </p>
          ) : null}
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => setEditingLinks(false)}>
          Cancel
        </Button>
        <Button type="submit" loading={updateProfile.isPending}>
          Save links
        </Button>
      </div>
    </form>
  ) : (
    <div className="space-y-3 text-sm">
      {[
        { label: "LinkedIn", value: p.linkedinUrl },
        { label: "GitHub", value: p.githubUrl },
        { label: "Portfolio", value: p.portfolioUrl },
      ].map((item) => (
        <div key={item.label} className="flex items-center justify-between gap-3">
          <span className="font-medium text-muted-foreground">{item.label}</span>
          {item.value ? (
            <a
              href={item.value}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-w-0 items-center gap-1 font-medium text-primary hover:underline"
            >
              <span className="truncate">{item.value}</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </a>
          ) : (
            <span className="text-muted-foreground">Not added</span>
          )}
        </div>
      ))}
    </div>
  );

  const cyclesSectionBody = cycles.isPending ? (
    <CardListSkeleton rows={1} />
  ) : cycles.isError ? (
    <ErrorState message="Could not load placement cycles." onRetry={() => void cycles.refetch()} />
  ) : (
    <div className="space-y-2.5">
      {cycles.data.map((cycle) => (
        <div
          key={cycle.id}
          className="flex items-center justify-between gap-3 rounded-sm border border-border p-3"
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">{cycle.name}</p>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {formatDate(cycle.startDate)} – {formatDate(cycle.endDate)}
              </span>
            </p>
          </div>
          <StatusBadge status={cycle.enrolled ? "enrolled" : "pending"} />
        </div>
      ))}
    </div>
  );

  const additionalSectionBody = (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>Verification status</span>
        <span className="font-medium text-foreground">
          {p.verifiedAt ? `Verified ${formatDate(p.verifiedAt)}` : "Awaiting verification"}
        </span>
      </div>
      <div
        className={
          p.flag.isFlagged
            ? "flex items-start gap-2.5 rounded-sm border border-danger/35 bg-danger-soft p-3 text-sm text-danger-soft-foreground"
            : "flex items-center gap-2.5 rounded-sm border border-border bg-surface-muted/40 p-3 text-sm text-foreground"
        }
      >
        {p.flag.isFlagged ? (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <ShieldCheck className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
        )}
        <div>
          <p className="font-medium">
            {p.flag.isFlagged ? "Placement flag active" : "No active placement flags"}
          </p>
          {p.flag.comment ? <p className="mt-0.5 text-xs">{p.flag.comment}</p> : null}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Profile"
        description="Personal info, read-only university academics, and placement resumes."
      />

      {/* Identity Header */}
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-foreground">{p.fullName || "Student"}</h2>
              <StatusBadge status={profileStatus} />
            </div>
            <p className="text-sm text-muted-foreground tabular-nums">
              {p.regNo} · {p.degree.code} ({p.specialization}) · Batch {p.graduationYear}
            </p>
            <p className="text-xs text-muted-foreground">{p.mujEmail}</p>
          </div>
          {completeness.data ? (
            <div className="flex items-center gap-3 self-start sm:self-center">
              <CompletenessRing percent={completeness.data.percent} />
              <div className="text-xs">
                <p className="font-semibold text-foreground">Profile completeness</p>
                <p className="text-muted-foreground">
                  {completeness.data.items.filter((i) => i.done).length} of{" "}
                  {completeness.data.items.length} complete
                </p>
              </div>
            </div>
          ) : null}
        </div>
      </Card>

      {/* Mobile sticky section jump chips */}
      <nav
        aria-label="Profile sections"
        className="sticky top-16 z-20 -mx-4 flex gap-2 overflow-x-auto border-b border-border bg-background/95 px-4 py-2.5 backdrop-blur-md md:hidden"
      >
        {ANCHOR_ITEMS.map((item) => (
          <a
            key={item.id}
            href={`#${item.id}`}
            className="inline-flex min-h-9 shrink-0 items-center rounded-pill border border-border bg-surface px-3 text-xs font-semibold text-foreground"
          >
            {item.label}
          </a>
        ))}
      </nav>

      {isDesktop ? (
        <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
          <div className="space-y-6">
            <Card id="personal">
              <CardHeader className="flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle>Personal Details</CardTitle>
                  <CardDescription>Contact details used for placement notifications.</CardDescription>
                </div>
                {!editingPersonal ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setEditingPersonal(true)}
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </Button>
                ) : null}
              </CardHeader>
              <CardContent>{personalSectionBody}</CardContent>
            </Card>

            <Card id="academics">
              <CardHeader>
                <CardTitle>Academic Information &amp; Performance</CardTitle>
                <CardDescription>
                  Read-only records uploaded by the Placement Cell after semester results.
                </CardDescription>
              </CardHeader>
              <CardContent>{academicsSectionBody}</CardContent>
            </Card>

            <Card id="semesters">
              <CardHeader>
                <CardTitle>Semester Records</CardTitle>
                <CardDescription>Semester-by-semester SGPA history.</CardDescription>
              </CardHeader>
              <CardContent>{semestersSectionBody}</CardContent>
            </Card>
          </div>

          <div className="space-y-6">
            <Card id="links">
              <CardHeader className="flex-row items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle>Links</CardTitle>
                    <Badge variant="neutral">Pending backend support</Badge>
                  </div>
                  <CardDescription>Optional external portfolio and developer profiles.</CardDescription>
                </div>
                {!editingLinks ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setEditingLinks(true)}
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </Button>
                ) : null}
              </CardHeader>
              <CardContent>{linksSectionBody}</CardContent>
            </Card>

            <Card id="resumes">
              <CardHeader>
                <CardTitle>Resumes</CardTitle>
                <CardDescription>Manage PDF resumes attached to drive applications.</CardDescription>
              </CardHeader>
              <CardContent>
                <ResumeSection />
              </CardContent>
            </Card>

            <Card id="cycles">
              <CardHeader>
                <CardTitle>Placement Cycles</CardTitle>
                <CardDescription>Enrolled placement seasons.</CardDescription>
              </CardHeader>
              <CardContent>{cyclesSectionBody}</CardContent>
            </Card>

            <Card id="additional">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Flag className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Additional Information</span>
                </CardTitle>
              </CardHeader>
              <CardContent>{additionalSectionBody}</CardContent>
            </Card>
          </div>
        </div>
      ) : (
        <Accordion
          type="multiple"
          defaultValue={["personal", "academics", "resumes"]}
          className="space-y-3"
        >
          {[
            {
              id: "personal",
              title: "Personal Details",
              action: !editingPersonal ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setEditingPersonal(true)}
                >
                  Edit
                </Button>
              ) : null,
              body: personalSectionBody,
            },
            { id: "academics", title: "Academic Performance", body: academicsSectionBody },
            { id: "semesters", title: "Semester Records", body: semestersSectionBody },
            {
              id: "links",
              title: "Links (Optional)",
              action: !editingLinks ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setEditingLinks(true)}
                >
                  Edit
                </Button>
              ) : null,
              body: linksSectionBody,
            },
            { id: "resumes", title: "Resumes", body: <ResumeSection /> },
            { id: "cycles", title: "Placement Cycles", body: cyclesSectionBody },
            { id: "additional", title: "Additional Information", body: additionalSectionBody },
          ].map((sec) => (
            <AccordionItem
              key={sec.id}
              id={sec.id}
              value={sec.id}
              className="scroll-mt-32 overflow-hidden rounded-md border border-border bg-surface shadow-card"
            >
              <AccordionTrigger className="flex min-h-12 w-full items-center justify-between px-4 py-3 text-left text-base font-semibold text-foreground [&[data-state=open]>svg]:rotate-180">
                <span>{sec.title}</span>
                <ChevronDown
                  className="h-4 w-4 text-muted-foreground transition-transform duration-200"
                  aria-hidden="true"
                />
              </AccordionTrigger>
              <AccordionContent className="border-t border-border px-4 py-4">
                {sec.action ? <div className="mb-3 flex justify-end">{sec.action}</div> : null}
                {sec.body}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      )}

      <CorrectionRequestDialog
        open={correctionOpen}
        onOpenChange={setCorrectionOpen}
        fieldLabel={correctionTarget}
      />
    </div>
  );
}
