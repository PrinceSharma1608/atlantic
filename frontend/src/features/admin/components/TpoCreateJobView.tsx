"use client";
import { useManageTpoJobMutation } from "../hooks/use-tpo-jobs";
import { Choices, Pick, localDate } from "@/features/tpo/components/Controls";
import {
  useTpoPlacementOptionsQuery,
  useTpoFormOptionsQuery,
} from "@/features/tpo/hooks/use-tpo-admin";
import type { TpoManageJobDetail } from "@/types/domain";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { toast } from "@/components/feedback/toaster";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCreateTpoJobMutation } from "@/features/admin/hooks/use-tpo-jobs";
import { isApiError } from "@/lib/api/errors";
import { formatInrToLpa } from "@/lib/utils/format";
import type {
  ApplicationFieldConfig,
  ApplicationFieldType,
  EligibilityCriteriaConfig,
  PlacementRuleType,
  RecruitmentRound,
} from "@/types/domain";

const BIODATA_KEYS = [
  "name",
  "cgpa",
  "personal_email",
  "phone_no",
  "reg_no",
  "email",
  "specialization",
  "degree_code",
  "graduation_year",
  "active_backlogs",
];

const CUSTOM_FIELD_TYPES: ApplicationFieldType[] = [
  "text",
  "textarea",
  "tel",
  "number",
  "email",
  "url",
  "date",
  "select",
  "radio",
  "multiselect",
  "checkbox",
  "boolean",
];

/** TPO Job creation page backed by POST /tpo/jobs/create/. */
export function TpoCreateJobView({
  job,
  close,
  publish = false,
}: { publish?: boolean; job?: TpoManageJobDetail; close?: () => void } = {}) {
  const manage = useManageTpoJobMutation(job?.jobId ?? 0);
  const options = useTpoPlacementOptionsQuery().data;
  const form = useTpoFormOptionsQuery(job?.jobId).data;
  const original = job?.eligibilityCriteria ?? {};
  const [extra, change] = useState<EligibilityCriteriaConfig>({
    allowUnverifiedStudents: original.allowUnverifiedStudents,
    requireVerifiedProfile: original.requireVerifiedProfile,
    requireVerifiedDocuments: original.requireVerifiedDocuments,
    requireVerifiedCgpa: original.requireVerifiedCgpa,
    requireResume: original.requireResume,
    eligibleDegrees: original.eligibleDegrees,
    eligiblePrograms: original.eligiblePrograms,
    maxEducationGapYears: original.maxEducationGapYears,
    maxTotalBacklogs: original.maxTotalBacklogs,
    minDiplomaPercentage: original.minDiplomaPercentage,
  });
  const [editing, setEditing] = useState(job?.editAllowed ?? false);
  const [deadline, setDeadline] = useState(localDate(job?.editClosesAt));
  const draft = !job || job.status === "DRAFT";
  const details = job?.jobDetails ?? {};
  const router = useRouter();
  const createMutation = useCreateTpoJobMutation();

  const [companyName, setCompanyName] = useState(String(job?.companyName ?? ""));
  const [jobTitle, setJobTitle] = useState(String(job?.jobTitle ?? ""));
  const [jobDescription, setJobDescription] = useState(String(job?.jobDescription ?? ""));
  const [ctcInr, setCtcInr] = useState(String(job?.ctc ?? ""));
  const [location, setLocation] = useState(String(details.location ?? ""));
  const [employmentType, setEmploymentType] = useState(
    String(details.jobType ?? details.employmentType ?? "Full Time"),
  );
  const [workMode, setWorkMode] = useState(String(details.workMode ?? ""));

  const [batchesText, setBatchesText] = useState(
    String(original.graduationBatches?.join(", ") ?? ""),
  );
  const [minCgpa, setMinCgpa] = useState(String(original.minCgpa ?? ""));
  const [maxBacklogs, setMaxBacklogs] = useState(String(original.maxActiveBacklogs ?? ""));
  const [min10th, setMin10th] = useState(String(original.min10thPercentage ?? ""));
  const [min12th, setMin12th] = useState(String(original.min12thPercentage ?? ""));
  const [allowLateral, setAllowLateral] = useState(original.allowLateralEntry ?? true);
  const [placementRuleType, setPlacementRuleType] = useState<"" | PlacementRuleType>(
    original.placementRule?.type ??
      (original.allowPlacedStudents == null
        ? ""
        : original.allowPlacedStudents
          ? "ALLOW_ALL"
          : "UNPLACED_ONLY"),
  );
  const [placementRuleValue, setPlacementRuleValue] = useState(
    String(original.placementRule?.value ?? ""),
  );

  const [rounds, setRounds] = useState<RecruitmentRound[]>(
    job?.recruitmentTimeline?.map((r) => ({ ...r, date: localDate(r.date) })) ?? [
      { roundId: 10, name: "Online Assessment", date: "" },
      { roundId: 20, name: "Technical Interview", date: "" },
    ],
  );

  const [fields, setFields] = useState<ApplicationFieldConfig[]>(
    job?.applicationFields ?? [
      { id: "name", label: "Student Name", source: "biodata", field: "name", required: true },
      { id: "cgpa", label: "CGPA", source: "biodata", field: "cgpa", required: true },
    ],
  );

  const [opensAt, setOpensAt] = useState(String(localDate(job?.opensAt) ?? ""));
  const [closesAt, setClosesAt] = useState(String(localDate(job?.closesAt) ?? ""));
  const [status, setStatus] = useState<"DRAFT" | "PUBLISHED">("DRAFT");
  const [formError, setFormError] = useState<string | null>(null);

  const addRound = () => {
    const nextId = Math.max(0, ...rounds.map((r) => r.roundId)) + 10;
    setRounds((prev) => [...prev, { roundId: nextId, name: "", date: "" }]);
  };

  const addBiodataField = () => {
    const idx = fields.length + 1;
    setFields((prev) => [
      ...prev,
      {
        id: `biodata_${idx}`,
        label: "Personal Email",
        source: "biodata",
        field: "personal_email",
        required: true,
      },
    ]);
  };

  const addCustomField = () => {
    const idx = fields.length + 1;
    setFields((prev) => [
      ...prev,
      {
        id: `custom_field_${idx}`,
        label: `Question ${idx}`,
        source: "custom",
        type: "text",
        required: false,
        options: [],
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!companyName.trim() || !jobTitle.trim()) {
      setFormError("Company name and job title are required.");
      return;
    }

    const criteria: EligibilityCriteriaConfig = { ...extra, allowLateralEntry: allowLateral };
    const batches = batchesText.trim() ? batchesText.split(",").map((x) => Number(x.trim())) : [];
    if (batches.some((x) => !Number.isInteger(x) || x < 2000 || x > 2100))
      return setFormError("Enter graduation years between 2000 and 2100.");
    if (batches.length) criteria.graduationBatches = [...new Set(batches)];
    if (new Set(fields.map((x) => x.id.trim())).size !== fields.length)
      return setFormError("Each question needs a unique field ID.");
    if (
      (publish || status === "PUBLISHED") &&
      (!opensAt || !closesAt || new Date(closesAt) <= new Date())
    )
      return setFormError("Enter both dates and choose a future closing time.");
    if (
      publish &&
      job?.status === "CLOSED" &&
      job.closesAt &&
      new Date(closesAt) <= new Date(job.closesAt)
    )
      return setFormError("Reopening requires a later closing date.");
    if (opensAt && closesAt && opensAt >= closesAt)
      return setFormError("Closing time must follow opening time.");
    if (minCgpa.trim()) criteria.minCgpa = Number(minCgpa.trim());
    if (maxBacklogs.trim()) criteria.maxActiveBacklogs = Number.parseInt(maxBacklogs.trim(), 10);
    if (min10th.trim()) criteria.min10thPercentage = Number(min10th.trim());
    if (min12th.trim()) criteria.min12thPercentage = Number(min12th.trim());
    if (placementRuleType) {
      criteria.placementRule = {
        type: placementRuleType,
        ...(placementRuleValue.trim() ? { value: Number(placementRuleValue.trim()) } : {}),
      };
    }

    const cleanRounds = rounds
      .filter((r) => r.name.trim().length > 0)
      .map((r) => ({
        roundId: r.roundId,
        name: r.name.trim(),
        description: r.description?.trim() || undefined,
        ...(r.date ? { date: new Date(r.date).toISOString() } : {}),
      }));

    const cleanFields = fields.map((f) => {
      if (f.source === "biodata") {
        return {
          id: f.id.trim(),
          label: f.label.trim(),
          source: "biodata" as const,
          field: f.field ?? "name",
          required: Boolean(f.required),
        };
      }
      const needsOpts = f.type === "select" || f.type === "radio" || f.type === "multiselect";
      return {
        id: f.id.trim(),
        label: f.label.trim(),
        source: "custom" as const,
        type: f.type ?? "text",
        required: Boolean(f.required),
        ...(needsOpts && f.options
          ? { options: f.options.filter((o) => o.trim().length > 0) }
          : {}),
      };
    });

    try {
      const payload = {
        companyName: companyName.trim(),
        jobTitle: jobTitle.trim(),
        jobDescription: jobDescription.trim() || null,
        ctc: ctcInr.trim() ? Number(ctcInr.trim()) : null,
        jobDetails: {
          ...details,
          location: location.trim(),
          jobType: employmentType.trim(),
          workMode: workMode.trim(),
        },
        eligibilityCriteria: criteria,
        recruitmentTimeline: cleanRounds,
        ...(draft ? { applicationFields: cleanFields } : {}),
        editAllowed: editing,
        editClosesAt: editing && deadline ? new Date(deadline).toISOString() : null,
        opensAt: opensAt ? new Date(opensAt).toISOString() : null,
        closesAt: closesAt ? new Date(closesAt).toISOString() : null,
      };
      if (job) {
        const changes: import("@/types/domain").TpoManageJobPayload = { ...payload };
        if (!publish && opensAt === localDate(job.opensAt)) delete changes.opensAt;
        if (!publish && closesAt === localDate(job.closesAt)) delete changes.closesAt;
        if (editing === !!job.editAllowed && deadline === localDate(job.editClosesAt)) {
          delete changes.editAllowed;
          delete changes.editClosesAt;
        }
        if (
          location === String(details.location ?? "") &&
          employmentType === String(details.jobType ?? details.employmentType ?? "Full Time") &&
          workMode === String(details.workMode ?? "")
        )
          delete changes.jobDetails;
        if (publish) changes.status = "PUBLISHED";
        await manage.mutateAsync(changes);
        toast.success("Job updated");
        close?.();
        return;
      }
      await createMutation.mutateAsync({ ...payload, status });
      toast.success(status === "PUBLISHED" ? "Job published" : "Draft saved");
      router.push("/admin/jobs");
    } catch (error) {
      if (isApiError(error)) {
        const firstField = error.fields ? Object.values(error.fields)[0]?.[0] : undefined;
        setFormError(firstField ?? error.message);
      } else {
        setFormError("Could not create job posting.");
      }
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <Link
        href="/admin/jobs"
        className="text-primary inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        <span>Back to jobs</span>
      </Link>

      <PageHeader
        title={publish ? "Set dates and publish" : job ? "Edit posting" : "Create Job Posting"}
        description="Configure drive details, eligibility, rounds, and form fields"
      />

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
        <nav aria-label="Posting sections" className="flex flex-wrap gap-2">
          {["overview", "eligibility", "rounds", ...(draft ? ["questions"] : []), "schedule"].map(
            (id, i) => (
              <a
                key={id}
                href={"#" + id}
                className="border-border bg-surface hover:border-primary hover:text-primary rounded-full border px-3 py-2 text-sm font-medium capitalize"
              >
                {i + 1} · {id}
              </a>
            ),
          )}
        </nav>{" "}
        <Card id="overview" className="scroll-mt-24">
          <CardHeader>
            <CardTitle>Basic information</CardTitle>
            <CardDescription>CTC is entered in INR per year and displayed as LPA.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tpo-company">Company name *</Label>
              <Input
                id="tpo-company"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Example Technologies"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpo-title">Job title *</Label>
              <Input
                id="tpo-title"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="Software Development Engineer"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpo-ctc">Annual CTC (INR)</Label>
              <Input
                id="tpo-ctc"
                inputMode="numeric"
                value={ctcInr}
                onChange={(e) => setCtcInr(e.target.value)}
                placeholder="1800000"
              />
              {ctcInr.trim() ? (
                <p className="text-muted-foreground text-xs">
                  Displays to students as: <strong>{formatInrToLpa(ctcInr)}</strong>
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpo-location">Location</Label>
              <Input
                id="tpo-location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Bangalore"
              />
            </div>
            <div className="space-y-1.5">
              <datalist id="employment-kinds">
                <option value="Full Time" />
                <option value="Internship" />
              </datalist>
              <Label htmlFor="tpo-emp-type">Employment type</Label>
              <Input
                id="tpo-emp-type"
                list="employment-kinds"
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpo-work-mode">Work mode</Label>
              <Input
                id="tpo-work-mode"
                value={workMode}
                onChange={(e) => setWorkMode(e.target.value)}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="tpo-desc">Job description</Label>
              <textarea
                id="tpo-desc"
                rows={3}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                className="border-border bg-surface w-full rounded-md border px-3 py-2 text-sm"
              />
            </div>
          </CardContent>
        </Card>
        <Card id="eligibility" className="scroll-mt-24">
          <CardHeader>
            <CardTitle>Eligibility criteria</CardTitle>
            <CardDescription>Leave fields blank to impose no restriction.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <div className="bg-primary/5 col-span-full space-y-3 rounded-xl p-4">
              <Pick
                label="Who can apply?"
                value={String(extra.allowUnverifiedStudents ?? "")}
                empty="Use individual verification rules"
                items={[
                  ["false", "Only verified students"],
                  ["true", "All eligible students, including pending verification"],
                ]}
                onChange={(v) =>
                  change({ ...extra, allowUnverifiedStudents: v ? v === "true" : undefined })
                }
              />
              <p className="text-muted-foreground text-sm">
                {extra.allowUnverifiedStudents
                  ? "Verification checks below apply at shortlisting. Cutoffs, required files and resumes still apply now."
                  : "Minimum CGPA and school cutoffs require verified results by default."}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["requireVerifiedProfile", "Verified academic profile"],
                    ["requireVerifiedCgpa", "Verified CGPA"],
                    ["requireVerifiedDocuments", "Verified qualifications and proof"],
                    ["requireResume", "Resume on file"],
                  ] as const
                ).map(([k, label]) => (
                  <Pick
                    key={k}
                    label={label}
                    empty="Default"
                    items={[
                      ["true", "Required"],
                      ["false", "Optional"],
                    ]}
                    value={String(extra[k] ?? "")}
                    onChange={(v) => change({ ...extra, [k]: v ? v === "true" : undefined })}
                  />
                ))}
              </div>
            </div>
            <Choices
              label="Degrees"
              items={options?.degrees.map((d) => [d.degreeId, d.degreeName]) ?? []}
              value={extra.eligibleDegrees ?? []}
              onChange={(v) =>
                change({
                  ...extra,
                  eligibleDegrees: v.length ? v.map(Number) : undefined,
                  eligiblePrograms: undefined,
                })
              }
            />
            <Choices
              label="Programs"
              items={
                options?.programs
                  .filter(
                    (x) => !extra.eligibleDegrees || extra.eligibleDegrees.includes(x.degreeId),
                  )
                  .map((d) => [d.programId, d.label]) ?? []
              }
              value={extra.eligiblePrograms ?? []}
              onChange={(v) =>
                change({ ...extra, eligiblePrograms: v.length ? v.map(Number) : undefined })
              }
            />
            <div className="space-y-1.5">
              <Choices
                label="Available graduation years"
                items={options?.graduationYears.map((y) => [y, String(y)]) ?? []}
                value={batchesText.split(",").filter(Boolean).map(Number)}
                onChange={(v) => setBatchesText(v.join(", "))}
              />
              <Label htmlFor="tpo-batches">Graduation batches</Label>
              <Input
                id="tpo-batches"
                value={batchesText}
                onChange={(e) => setBatchesText(e.target.value)}
                placeholder="2028"
              />
            </div>
            {(
              [
                ["maxTotalBacklogs", "Max total backlogs"],
                ["maxEducationGapYears", "Max gap years"],
                ["minDiplomaPercentage", "Min diploma %"],
              ] as const
            ).map(([k, label]) => (
              <label className="text-sm" key={k}>
                {label}
                <Input
                  type="number"
                  min={0}
                  step={k === "minDiplomaPercentage" ? 0.01 : 1}
                  value={extra[k] ?? ""}
                  onChange={(e) =>
                    change({ ...extra, [k]: e.target.value ? Number(e.target.value) : undefined })
                  }
                />
              </label>
            ))}
            <div className="space-y-1.5">
              <Label htmlFor="tpo-min-cgpa">Min CGPA</Label>
              <Input
                id="tpo-min-cgpa"
                inputMode="decimal"
                value={minCgpa}
                onChange={(e) => setMinCgpa(e.target.value)}
                placeholder="7.5"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpo-max-backlogs">Max active backlogs</Label>
              <Input
                id="tpo-max-backlogs"
                inputMode="numeric"
                value={maxBacklogs}
                onChange={(e) => setMaxBacklogs(e.target.value)}
                placeholder="0"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpo-10th">Min 10th %</Label>
              <Input
                id="tpo-10th"
                inputMode="decimal"
                value={min10th}
                onChange={(e) => setMin10th(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpo-12th">Min 12th %</Label>
              <Input
                id="tpo-12th"
                inputMode="decimal"
                value={min12th}
                onChange={(e) => setMin12th(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpo-rule">Placement rule</Label>
              <select
                id="tpo-rule"
                value={placementRuleType}
                onChange={(e) => {
                  setPlacementRuleType(e.target.value as "" | PlacementRuleType);
                  setPlacementRuleValue("");
                }}
                className="border-border bg-surface h-11 w-full rounded-md border px-3 text-sm"
              >
                <option value="">None</option>
                {(
                  form?.placementRules ?? [
                    "UNPLACED_ONLY",
                    "ALLOW_ALL",
                    "PACKAGE_MULTIPLIER",
                    "PACKAGE_INCREMENT",
                    "MINIMUM_PACKAGE",
                  ]
                ).map((rule) => (
                  <option key={rule} value={rule}>
                    {rule.replaceAll("_", " ").toLowerCase()}
                  </option>
                ))}
              </select>
            </div>
            {placementRuleType === "PACKAGE_MULTIPLIER" ||
            placementRuleType === "PACKAGE_INCREMENT" ||
            placementRuleType === "MINIMUM_PACKAGE" ? (
              <div className="space-y-1.5">
                <Label htmlFor="tpo-rule-val">Rule value (multiplier or INR)</Label>
                <Input
                  id="tpo-rule-val"
                  inputMode="decimal"
                  value={placementRuleValue}
                  onChange={(e) => setPlacementRuleValue(e.target.value)}
                />
              </div>
            ) : null}
            <label className="flex items-center gap-2 text-sm sm:col-span-3">
              <input
                type="checkbox"
                checked={allowLateral}
                onChange={(e) => setAllowLateral(e.target.checked)}
                className="accent-primary size-4"
              />
              <span>Allow lateral-entry students</span>
            </label>
          </CardContent>
        </Card>
        <Card id="rounds" className="scroll-mt-24">
          <CardHeader className="flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Recruitment timeline</CardTitle>
              <CardDescription>Ordered rounds with stable unique round IDs.</CardDescription>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={addRound}>
              <Plus className="size-4" aria-hidden="true" />
              <span>Add round</span>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {rounds.map((r, idx) => (
              <div
                key={r.roundId}
                className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[80px_1fr_220px_1fr_auto]"
              >
                <Input
                  aria-label="Round ID"
                  inputMode="numeric"
                  value={String(r.roundId)}
                  onChange={(e) => {
                    const nextId = Number.parseInt(e.target.value, 10) || 0;
                    setRounds((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, roundId: nextId } : item)),
                    );
                  }}
                />
                <Input
                  aria-label="Round name"
                  placeholder="Round name"
                  value={r.name}
                  onChange={(e) =>
                    setRounds((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item)),
                    )
                  }
                />
                <Input
                  aria-label="Round date"
                  type="datetime-local"
                  value={r.date ?? ""}
                  onChange={(e) =>
                    setRounds((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, date: e.target.value } : item)),
                    )
                  }
                />
                <Input
                  aria-label="Round instructions"
                  placeholder="Instructions"
                  value={r.description ?? ""}
                  onChange={(e) =>
                    setRounds(
                      rounds.map((x, i) => (idx === i ? { ...x, description: e.target.value } : x)),
                    )
                  }
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Remove round"
                  onClick={() => setRounds((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <Trash2 className="text-danger size-4" aria-hidden="true" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
        {draft && (
          <Card id="questions" className="scroll-mt-24">
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Application form builder</CardTitle>
                <CardDescription>
                  Mix locked biodata fields and custom student questions.
                </CardDescription>
              </div>
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" onClick={addBiodataField}>
                  + Biodata field
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={addCustomField}>
                  + Custom field
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {fields.map((f, idx) => (
                <div
                  key={`${f.id}-${idx}`}
                  className="border-border grid gap-3 rounded-md border p-3 sm:grid-cols-4"
                >
                  <Input
                    aria-label="Field ID"
                    value={f.id}
                    onChange={(e) =>
                      setFields((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, id: e.target.value } : item)),
                      )
                    }
                  />
                  <Input
                    aria-label="Field label"
                    value={f.label}
                    onChange={(e) =>
                      setFields((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, label: e.target.value } : item,
                        ),
                      )
                    }
                  />
                  {f.source === "biodata" ? (
                    <select
                      aria-label="Biodata key"
                      value={f.field ?? "name"}
                      onChange={(e) =>
                        setFields((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, field: e.target.value } : item,
                          ),
                        )
                      }
                      className="border-border bg-surface h-11 rounded-md border px-2 text-sm"
                    >
                      {(form?.biodataFields.map((x) => x.field) ?? BIODATA_KEYS).map((k) => (
                        <option key={k} value={k}>
                          biodata:{k}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      aria-label="Custom field type"
                      value={f.type ?? "text"}
                      onChange={(e) =>
                        setFields((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, type: e.target.value as ApplicationFieldType }
                              : item,
                          ),
                        )
                      }
                      className="border-border bg-surface h-11 rounded-md border px-2 text-sm"
                    >
                      {(form?.customTypes ?? CUSTOM_FIELD_TYPES).map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-xs">
                      <input
                        type="checkbox"
                        checked={Boolean(f.required)}
                        onChange={(e) =>
                          setFields((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, required: e.target.checked } : item,
                            ),
                          )
                        }
                        className="accent-primary size-4"
                      />
                      Required
                    </label>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Remove field"
                      onClick={() => setFields((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="text-danger size-4" aria-hidden="true" />
                    </Button>
                  </div>

                  {f.source !== "biodata" &&
                  (f.type === "select" || f.type === "radio" || f.type === "multiselect") ? (
                    <div className="sm:col-span-4">
                      <Input
                        aria-label="Options comma separated"
                        placeholder="Comma-separated options (e.g. Bangalore, Delhi)"
                        value={(f.options ?? []).join(", ")}
                        onChange={(e) =>
                          setFields((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    options: e.target.value.split(",").map((s) => s.trim()),
                                  }
                                : item,
                            ),
                          )
                        }
                      />
                    </div>
                  ) : null}
                </div>
              ))}
            </CardContent>
          </Card>
        )}
        <Card id="schedule" className="scroll-mt-24">
          <CardHeader>
            <CardTitle>Publication window &amp; initial status</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="tpo-opens">Opens at</Label>
              <Input
                id="tpo-opens"
                required={publish || status === "PUBLISHED"}
                type="datetime-local"
                value={opensAt}
                onChange={(e) => setOpensAt(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpo-closes">Closes at</Label>
              <Input
                id="tpo-closes"
                required={publish || status === "PUBLISHED"}
                type="datetime-local"
                value={closesAt}
                onChange={(e) => setClosesAt(e.target.value)}
              />
            </div>
            <label className="text-sm">
              <input
                type="checkbox"
                checked={editing}
                onChange={(e) => setEditing(e.target.checked)}
              />{" "}
              Allow application edits
            </label>
            {editing && (
              <label>
                Edit deadline
                <Input
                  type="datetime-local"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                />
              </label>
            )}
            {!job && (
              <div className="space-y-1.5">
                <Label htmlFor="tpo-status">Initial status</Label>
                <select
                  id="tpo-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as "DRAFT" | "PUBLISHED")}
                  className="border-border bg-surface h-11 w-full rounded-md border px-3 text-sm"
                >
                  <option value="DRAFT">DRAFT</option>
                  <option value="PUBLISHED">PUBLISHED</option>
                </select>
              </div>
            )}
          </CardContent>
        </Card>
        {formError && (
          <p
            role="alert"
            className="bg-danger-soft text-danger-soft-foreground rounded-lg p-3 text-sm"
          >
            {formError}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          {close ? (
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
          ) : (
            <Button type="button" variant="outline" asChild>
              <Link href="/admin/jobs">Cancel</Link>
            </Button>
          )}
          <Button type="submit" loading={createMutation.isPending || manage.isPending}>
            {publish
              ? "Save and publish"
              : job
                ? "Save changes"
                : status === "PUBLISHED"
                  ? "Create & publish job"
                  : "Save draft"}
          </Button>
        </div>
      </form>
    </div>
  );
}
