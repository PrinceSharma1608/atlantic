"use client";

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
export function TpoCreateJobView() {
  const router = useRouter();
  const createMutation = useCreateTpoJobMutation();

  const [companyName, setCompanyName] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [ctcInr, setCtcInr] = useState("");
  const [location, setLocation] = useState("");
  const [employmentType, setEmploymentType] = useState("Full Time");
  const [workMode, setWorkMode] = useState("Hybrid");

  const [batchesText, setBatchesText] = useState("2028");
  const [minCgpa, setMinCgpa] = useState("");
  const [maxBacklogs, setMaxBacklogs] = useState("");
  const [min10th, setMin10th] = useState("");
  const [min12th, setMin12th] = useState("");
  const [allowLateral, setAllowLateral] = useState(true);
  const [placementRuleType, setPlacementRuleType] = useState<"" | PlacementRuleType>("");
  const [placementRuleValue, setPlacementRuleValue] = useState("");

  const [rounds, setRounds] = useState<RecruitmentRound[]>([
    { roundId: 10, name: "Online Assessment", date: "" },
    { roundId: 20, name: "Technical Interview", date: "" },
  ]);

  const [fields, setFields] = useState<ApplicationFieldConfig[]>([
    { id: "name", label: "Student Name", source: "biodata", field: "name", required: true },
    { id: "cgpa", label: "CGPA", source: "biodata", field: "cgpa", required: true },
  ]);

  const [opensAt, setOpensAt] = useState("2026-12-18T09:00");
  const [closesAt, setClosesAt] = useState("2027-12-25T23:59");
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

    const criteria: EligibilityCriteriaConfig = {
      allowLateralEntry: allowLateral,
    };
    const batches = batchesText
      .split(",")
      .map((s) => Number.parseInt(s.trim(), 10))
      .filter((n) => Number.isInteger(n) && n >= 2000 && n <= 2100);
    if (batches.length > 0) criteria.graduationBatches = Array.from(new Set(batches));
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
        ...(r.date ? { date: r.date } : {}),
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
        ...(needsOpts && f.options ? { options: f.options.filter((o) => o.trim().length > 0) } : {}),
      };
    });

    try {
      await createMutation.mutateAsync({
        companyName: companyName.trim(),
        jobTitle: jobTitle.trim(),
        jobDescription: jobDescription.trim() || null,
        ctc: ctcInr.trim() ? Number(ctcInr.trim()) : null,
        jobDetails: {
          ...(location.trim() ? { location: location.trim() } : {}),
          ...(employmentType.trim() ? { employment_type: employmentType.trim() } : {}),
          ...(workMode.trim() ? { work_mode: workMode.trim() } : {}),
        },
        eligibilityCriteria: criteria,
        recruitmentTimeline: cleanRounds,
        applicationFields: cleanFields,
        opensAt: opensAt ? new Date(opensAt).toISOString() : null,
        closesAt: closesAt ? new Date(closesAt).toISOString() : null,
        status,
      });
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
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        <span>Back to jobs</span>
      </Link>

      <PageHeader title="Create Job Posting" description="Configure drive details, eligibility, rounds, and form fields" />

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6" noValidate>
        {formError ? (
          <p
            role="alert"
            className="rounded-md border border-danger/35 bg-danger-soft p-3 text-sm font-medium text-danger-soft-foreground"
          >
            {formError}
          </p>
        ) : null}

        <Card>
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
                <p className="text-xs text-muted-foreground">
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
              <Label htmlFor="tpo-emp-type">Employment type</Label>
              <Input
                id="tpo-emp-type"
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
                className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm"
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Eligibility criteria</CardTitle>
            <CardDescription>Leave fields blank to impose no restriction.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="tpo-batches">Graduation batches</Label>
              <Input
                id="tpo-batches"
                value={batchesText}
                onChange={(e) => setBatchesText(e.target.value)}
                placeholder="2028"
              />
            </div>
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
                onChange={(e) => setPlacementRuleType(e.target.value as "" | PlacementRuleType)}
                className="h-11 w-full rounded-md border border-border bg-surface px-3 text-sm"
              >
                <option value="">None</option>
                <option value="UNPLACED_ONLY">UNPLACED_ONLY</option>
                <option value="ALLOW_ALL">ALLOW_ALL</option>
                <option value="PACKAGE_MULTIPLIER">PACKAGE_MULTIPLIER</option>
                <option value="PACKAGE_INCREMENT">PACKAGE_INCREMENT</option>
                <option value="MINIMUM_PACKAGE">MINIMUM_PACKAGE</option>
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
                className="size-4 accent-primary"
              />
              <span>Allow lateral-entry students</span>
            </label>
          </CardContent>
        </Card>

        <Card>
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
              <div key={r.roundId} className="grid gap-3 sm:grid-cols-[100px_1fr_180px_auto]">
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
                  type="date"
                  value={r.date ?? ""}
                  onChange={(e) =>
                    setRounds((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, date: e.target.value } : item)),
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
                  <Trash2 className="size-4 text-danger" aria-hidden="true" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Application form builder</CardTitle>
              <CardDescription>Mix locked biodata fields and custom student questions.</CardDescription>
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
                className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-4"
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
                      prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item)),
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
                    className="h-11 rounded-md border border-border bg-surface px-2 text-sm"
                  >
                    {BIODATA_KEYS.map((k) => (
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
                    className="h-11 rounded-md border border-border bg-surface px-2 text-sm"
                  >
                    {CUSTOM_FIELD_TYPES.map((t) => (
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
                      className="size-4 accent-primary"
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
                    <Trash2 className="size-4 text-danger" aria-hidden="true" />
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

        <Card>
          <CardHeader>
            <CardTitle>Publication window &amp; initial status</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="tpo-opens">Opens at</Label>
              <Input
                id="tpo-opens"
                type="datetime-local"
                value={opensAt}
                onChange={(e) => setOpensAt(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpo-closes">Closes at</Label>
              <Input
                id="tpo-closes"
                type="datetime-local"
                value={closesAt}
                onChange={(e) => setClosesAt(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpo-status">Initial status</Label>
              <select
                id="tpo-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as "DRAFT" | "PUBLISHED")}
                className="h-11 w-full rounded-md border border-border bg-surface px-3 text-sm"
              >
                <option value="DRAFT">DRAFT</option>
                <option value="PUBLISHED">PUBLISHED</option>
              </select>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" asChild>
            <Link href="/admin/jobs">Cancel</Link>
          </Button>
          <Button type="submit" loading={createMutation.isPending}>
            {status === "PUBLISHED" ? "Create & publish job" : "Save draft"}
          </Button>
        </div>
      </form>
    </div>
  );
}
