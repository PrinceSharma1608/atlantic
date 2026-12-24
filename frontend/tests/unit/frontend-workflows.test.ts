import { describe, it, expect } from "vitest";
import { buildChanges } from "@/features/corrections/components/Changes";
import { toSnakeCase, toCamelCase } from "@/lib/api/case-mapper";
import {
  canCompleteJob,
  buildTpoReportPayload,
  buildTpoProfilePatchPayload,
} from "@/features/tpo/hooks/use-tpo-admin";
describe("Placement workflows", () => {
  it("preserves exact form IDs on reads and writes", () => {
    const answers = { custom_field_1: 0, portfolioURL: "example", hasExperience: false };
    expect(toCamelCase({ job_id: 9, answers })).toEqual({ jobId: 9, answers });
    expect(toSnakeCase({ jobId: 9, answers })).toEqual({ job_id: 9, answers });
  });
  it("only changes fields explicitly selected by staff", () => {
    const changes = buildChanges({
      "personal.name": "A",
      "s-12.sgpa": 9,
      "q-8.verified": false,
      "q-8.percentage": 80,
    });
    expect(toSnakeCase(buildTpoProfilePatchPayload({ changes }))).toEqual({
      changes: {
        personal: { name: "A" },
        semester_results: [{ semester: 12, sgpa: 9 }],
        qualifications: [{ qualification_id: 8, verified: false, percentage: 80 }],
      },
    });
  });
  it.each(["APPLIED", "SELECTED", "SHORTLISTED"])(
    "blocks completion with %s applicants",
    (status) => expect(canCompleteJob([{ status }])).toBe(false),
  );
  it("sends company report filters", () =>
    expect(
      buildTpoReportPayload({
        reportType: "company",
        filters: { placement_status: "PLACED", min_ctc: 500000 },
      }),
    ).toEqual({
      report_type: "company",
      filters: { placement_status: "PLACED", min_ctc: 500000 },
    }));
  it.each([false, true])("preserves the verification decision %s", (allowUnverifiedStudents) =>
    expect(toSnakeCase({ eligibilityCriteria: { allowUnverifiedStudents } })).toEqual({
      eligibility_criteria: { allow_unverified_students: allowUnverifiedStudents },
    }),
  );
});
