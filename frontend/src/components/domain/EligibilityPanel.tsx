import { CheckCircle2, XCircle } from "lucide-react";
import { StatusBadge } from "@/components/domain/StatusBadge";
import { formatCgpa } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import type { Eligibility, EligibilityRules, StudentAcademics, StudentProfile } from "@/types/domain";

export interface EligibilityPanelProps {
  eligibility: Eligibility;
  rules: EligibilityRules;
  profile?: StudentProfile;
  academics?: StudentAcademics;
}

interface RuleCheckRow {
  label: string;
  requirement: string;
  actual: string;
  passed: boolean | null;
}

function getQualificationPercentage(
  profile: StudentProfile | undefined,
  qualType: "10th" | "12th",
): number | null {
  const qual = profile?.qualifications.find((q) => q.type === qualType);
  if (!qual) return null;
  if (qual.percentage !== null) return qual.percentage;
  if (qual.cgpa !== null && qual.scale) {
    return Number(((qual.cgpa / qual.scale) * 100).toFixed(1));
  }
  return null;
}

/** Per-rule eligibility breakdown comparing drive criteria against the student's academic record. */
export function EligibilityPanel({
  eligibility,
  rules,
  profile,
  academics,
}: EligibilityPanelProps) {
  const rows: RuleCheckRow[] = [];

  if (rules.minCgpa !== null) {
    rows.push({
      label: "Minimum CGPA",
      requirement: `≥ ${formatCgpa(rules.minCgpa)}`,
      actual: academics ? formatCgpa(academics.cgpa) : "—",
      passed: academics ? academics.cgpa >= rules.minCgpa : null,
    });
  }

  if (rules.maxBacklogs !== null) {
    rows.push({
      label: "Active backlogs",
      requirement: `≤ ${rules.maxBacklogs}`,
      actual: academics ? String(academics.activeBacklogs) : "—",
      passed: academics ? academics.activeBacklogs <= rules.maxBacklogs : null,
    });
  }

  if (rules.branches.length > 0) {
    rows.push({
      label: "Eligible branches",
      requirement: rules.branches.join(", "),
      actual: profile ? profile.specialization : "—",
      passed: profile ? rules.branches.includes(profile.specialization) : null,
    });
  }

  if (rules.batches.length > 0) {
    rows.push({
      label: "Graduation batch",
      requirement: rules.batches.join(", "),
      actual: profile ? String(profile.graduationYear) : "—",
      passed: profile ? rules.batches.includes(profile.graduationYear) : null,
    });
  }

  if (rules.min10th !== null) {
    const tenthPct = getQualificationPercentage(profile, "10th");
    rows.push({
      label: "10th percentage",
      requirement: `≥ ${rules.min10th}%`,
      actual: tenthPct !== null ? `${tenthPct}%` : "—",
      passed: tenthPct !== null ? tenthPct >= rules.min10th : null,
    });
  }

  if (rules.min12th !== null) {
    const twelfthPct = getQualificationPercentage(profile, "12th");
    rows.push({
      label: "12th percentage",
      requirement: `≥ ${rules.min12th}%`,
      actual: twelfthPct !== null ? `${twelfthPct}%` : "—",
      passed: twelfthPct !== null ? twelfthPct >= rules.min12th : null,
    });
  }

  return (
    <div className="space-y-3 rounded-md border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">Eligibility check</h3>
        <StatusBadge status={eligibility.eligible ? "eligible" : "not_eligible"} />
      </div>

      {!eligibility.eligible && eligibility.reasons.length > 0 ? (
        <ul className="space-y-1 rounded-sm border border-danger/30 bg-danger-soft px-3 py-2 text-xs font-medium text-danger-soft-foreground">
          {eligibility.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      ) : null}

      <ul className="divide-y divide-border/70">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center justify-between gap-3 py-2 text-xs">
            <div className="flex items-center gap-2">
              {row.passed === true ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
              ) : row.passed === false ? (
                <XCircle className="h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
              ) : null}
              <span className="font-medium text-foreground">{row.label}</span>
            </div>
            <div className="text-right tabular-nums">
              <span className="text-muted-foreground">Needs {row.requirement}</span>
              <span
                className={cn(
                  "ml-2 font-semibold",
                  row.passed === false ? "text-danger" : "text-foreground",
                )}
              >
                (Yours: {row.actual})
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
