"use client";
import { useBiodataOptionsQuery } from "@/features/profile/hooks/use-profile";
import { useTpoProgramOptionsQuery } from "@/features/tpo/hooks/use-tpo-admin";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Pick } from "@/features/tpo/components/Controls";
import type { BiodataQualification } from "@/types/domain";
export type Edits = Record<string, string | number | boolean>;
const personal = ["name", "personalEmail", "phoneNo", "whatsappNo", "dateOfBirth", "gender"];
const academic = [
  "programId",
  "admissionYear",
  "graduationYear",
  "cgpa",
  "activeBacklogs",
  "totalBacklogs",
  "educationGapYears",
  "lateralEntry",
];
const qualification = [
  "qualificationTitle",
  "institutionName",
  "boardOrUniversity",
  "admissionYear",
  "passingYear",
  "percentage",
  "cgpa",
  "cgpaScale",
];
const label = (s: string) => s.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
export function buildChanges(edits: Edits) {
  const result: Record<string, unknown> = {};
  const groups: Record<string, Edits> = {};
  for (const [key, value] of Object.entries(edits)) {
    const [section, field] = key.split(".");
    if (!section || !field) continue;
    const group = (groups[section] ??= {});
    group[field] = value;
  }
  for (const [section, row] of Object.entries(groups)) {
    if (section.startsWith("q-"))
      ((result.qualifications ??= []) as Edits[]).push({
        qualificationId: Number(section.slice(2)),
        ...row,
      });
    else if (section.startsWith("s-"))
      ((result.semesterResults ??= []) as Edits[]).push({
        semester: Number(section.slice(2)),
        ...row,
      });
    else result[section] = row;
  }
  return result;
}
export function Changes({
  edits,
  set,
  qualifications,
  staff = false,
  max = 20,
}: {
  edits: Edits;
  set: (v: Edits) => void;
  qualifications: BiodataQualification[];
  staff?: boolean;
  max?: number;
}) {
  const [section, choose] = useState("personal"),
    [field, select] = useState(""),
    [value, enter] = useState("");
  const student = useBiodataOptionsQuery({}, !staff).data;
  const programs = useTpoProgramOptionsQuery({}, staff).data?.programs ?? student?.programs;
  const limit =
    programs?.find((p) => p.programId === student?.currentProgramId)?.maxSemesters ?? max;
  const fields =
    section === "personal"
      ? personal
      : section === "academic"
        ? academic
        : section.startsWith("s-")
          ? ["sgpa"]
          : staff
            ? [...qualification, "verified"]
            : qualification;
  const bool = ["verified", "lateralEntry"].includes(field);
  const numeric =
    (!bool && academic.includes(field)) ||
    ["sgpa", "percentage", "cgpaScale", "passingYear"].includes(field);
  const sections: import("@/features/tpo/components/Controls").Choice[] = [
    ["personal", "Personal"],
    ["academic", "Academic"],
    ...qualifications.map(
      (x) => ["q-" + x.qualificationId, x.qualificationType + " #" + x.qualificationId] as const,
    ),
    ...Array.from({ length: limit }, (_, i) => ["s-" + (i + 1), "Semester " + (i + 1)] as const),
  ];
  return (
    <div className="space-y-3">
      <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Pick
          label="Record"
          value={section}
          items={sections}
          onChange={(s) => {
            choose(s);
            select(s.startsWith("s-") ? "sgpa" : "");
            enter("");
          }}
        />
        <Pick
          label="Field"
          value={field}
          items={fields.map((f) => [f, label(f)])}
          onChange={(v) => {
            select(v);
            enter("");
          }}
        />
        {field === "programId" ? (
          <Pick
            label="New program"
            value={value}
            items={programs?.map((p) => [p.programId, p.label]) ?? []}
            onChange={enter}
          />
        ) : bool ? (
          <Pick
            label="New value"
            value={value}
            items={[
              ["yes", "Yes"],
              ["no", "No"],
            ]}
            onChange={enter}
          />
        ) : (
          <label className="text-sm">
            New value
            <Input
              type={numeric ? "number" : field === "dateOfBirth" ? "date" : "text"}
              step="any"
              value={value}
              onChange={(e) => enter(e.target.value)}
            />
          </label>
        )}
        <Button
          type="button"
          variant="outline"
          disabled={!section || !field || !value.trim()}
          onClick={() => {
            set({
              ...edits,
              [section + "." + field]: bool
                ? value === "yes"
                : numeric
                  ? Number(value)
                  : value.trim(),
            });
            enter("");
          }}
        >
          Add change
        </Button>
      </div>
      {Object.entries(edits).map(([k, v]) => (
        <div
          key={k}
          className="bg-primary/5 flex items-center justify-between gap-2 rounded-lg p-3 text-sm"
        >
          <span>
            {sections.find((x) => x[0] === k.split(".")[0])?.[1]} · {label(k.split(".")[1] ?? "")} →{" "}
            <strong>{String(v)}</strong>
          </span>
          <button
            type="button"
            onClick={() => {
              const next = { ...edits };
              delete next[k];
              set(next);
            }}
          >
            Remove
          </button>
        </div>
      ))}
    </div>
  );
}
export function Pages({
  offset,
  count,
  set,
}: {
  offset: number;
  count: number;
  set: (v: number) => void;
}) {
  return count > 50 || offset ? (
    <div className="flex items-center justify-between gap-2">
      <Button variant="outline" disabled={!offset} onClick={() => set(offset - 50)}>
        Previous
      </Button>
      {offset + 1}–{Math.min(count, offset + 50)} of {count}
      <Button variant="outline" disabled={offset + 50 >= count} onClick={() => set(offset + 50)}>
        Next
      </Button>
    </div>
  ) : null;
}
