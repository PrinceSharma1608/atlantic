import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DynamicApplicationForm } from "@/features/jobs/components/DynamicApplicationForm";
import { normalizeErrorPayload } from "@/lib/api/errors";
import { API_ROUTES } from "@/lib/api/routes";
import { isAllowedProxyPath } from "@/lib/bff/proxy-utils";
import {
  buildApplicantsCsv,
  buildBulkApplicantActionPayload,
  sanitizeSpreadsheetCell,
} from "@/lib/utils/csv";
import type { ApplicationFieldConfig } from "@/types/domain";

describe("Placement & TPO error normalizer", () => {
  it("handles {detail}, {message}, {reasons[]}, {invalid_reg_nos[]}, {field:'msg'}, {field:['msg']}, and ['msg']", () => {
    expect(normalizeErrorPayload(404, { detail: "Job not found" }).message).toBe("Job not found");
    expect(normalizeErrorPayload(400, { message: "Applications are closed" }).message).toBe(
      "Applications are closed",
    );

    const ineligible = normalizeErrorPayload(403, {
      message: "You are not eligible for this job",
      reasons: ["Minimum CGPA required: 8. Your CGPA: 7.5"],
    });
    expect(ineligible.message).toBe("You are not eligible for this job");
    expect(ineligible.reasons).toEqual(["Minimum CGPA required: 8. Your CGPA: 7.5"]);

    const invalidBatch = normalizeErrorPayload(400, {
      message: "Some students do not belong to the required recruitment stage",
      invalid_reg_nos: ["2427030999"],
    });
    expect(invalidBatch.invalidRegNos).toEqual(["2427030999"]);

    expect(normalizeErrorPayload(400, { phone_no: "Invalid format" }).fields).toEqual({
      phoneNo: ["Invalid format"],
    });
    expect(
      normalizeErrorPayload(400, { company_name: ["Company name is required"] }).fields,
    ).toEqual({
      companyName: ["Company name is required"],
    });
    expect(normalizeErrorPayload(400, ["Expected a JSON object"]).message).toBe(
      "Expected a JSON object",
    );
  });

  it("centralizes real backend URL prefixes in API_ROUTES and allows them in BFF proxy", () => {
    expect(API_ROUTES.biodata.personal).toBe("/api/biodata/personal/");
    expect(API_ROUTES.placements.jobs).toBe("/api/placement/jobs/");
    expect(API_ROUTES.tpo.jobs).toBe("/api/tpo/jobs/");
    expect(isAllowedProxyPath("/api/placement/jobs/1/apply/")).toBe(true);
    expect(isAllowedProxyPath("/api/tpo/jobs/create/")).toBe(true);
  });
});

describe("DynamicApplicationForm", () => {
  it("renders all 12 field types, locks readonly fields (even 0/false), and submits editable answers", async () => {
    const user = userEvent.setup();
    const onSubmitAnswers = vi.fn();

    const fields: ApplicationFieldConfig[] = [
      { id: "backlogs", label: "Active Backlogs", source: "biodata", type: "number", value: 0, readonly: true },
      { id: "lateral", label: "Lateral Entry", source: "biodata", type: "boolean", value: false, readonly: true },
      { id: "headline", label: "Headline", source: "custom", type: "text", required: true },
      { id: "bio", label: "Bio", source: "custom", type: "textarea" },
      { id: "phone", label: "Alt Phone", source: "custom", type: "tel" },
      { id: "score", label: "Coding Score", source: "custom", type: "number" },
      { id: "alt_email", label: "Alt Email", source: "custom", type: "email" },
      { id: "portfolio", label: "Portfolio", source: "custom", type: "url" },
      { id: "avail_date", label: "Available From", source: "custom", type: "date" },
      { id: "city", label: "City", source: "custom", type: "select", options: ["Delhi", "Bangalore"], required: true },
      { id: "shift", label: "Shift", source: "custom", type: "radio", options: ["Day", "Flexible"] },
      { id: "skills", label: "Skills", source: "custom", type: "multiselect", options: ["TS", "Python"] },
      { id: "agree", label: "Terms", source: "custom", type: "checkbox" },
    ];

    render(
      <DynamicApplicationForm
        fields={fields}
        canApply={true}
        onSubmitAnswers={onSubmitAnswers}
      />,
    );

    expect(screen.getByLabelText("Active Backlogs")).toBeDisabled();
    expect(screen.getByLabelText("Active Backlogs")).toHaveValue(0);
    expect(screen.getByLabelText("Lateral Entry")).toBeDisabled();
    expect(screen.getByLabelText("Lateral Entry")).not.toBeChecked();

    await user.type(screen.getByLabelText(/Headline/i), "Full-stack builder");
    await user.type(screen.getByLabelText(/Coding Score/i), "98");
    await user.selectOptions(screen.getByLabelText(/City/i), "Bangalore");
    await user.click(screen.getByLabelText("TS"));
    await user.click(screen.getByRole("button", { name: "Submit application" }));

    expect(onSubmitAnswers).toHaveBeenCalledTimes(1);
    const submitted = onSubmitAnswers.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(submitted.backlogs).toBeUndefined();
    expect(submitted.lateral).toBeUndefined();
    expect(submitted.headline).toBe("Full-stack builder");
    expect(submitted.score).toBe(98);
    expect(submitted.city).toBe("Bangalore");
    expect(submitted.skills).toEqual(["TS"]);
  });
});

describe("Bulk-action payload builder & CSV formula-injection guard", () => {
  it("deduplicates 10-digit reg_nos and defaults rejectRemaining to false", () => {
    const payload = buildBulkApplicantActionPayload({
      regNos: ["2427030001", "2427030001", "invalid", "2427030002"],
      status: "SHORTLISTED",
      roundId: 10,
    });
    expect(payload).toEqual({
      regNos: ["2427030001", "2427030002"],
      status: "SHORTLISTED",
      roundId: 10,
      rejectRemaining: false,
    });
  });

  it("prefixes =, +, -, @ with a single quote and preserves 0/false while rendering null empty", () => {
    expect(sanitizeSpreadsheetCell("=CMD('calc')")).toBe("'=CMD('calc')");
    expect(sanitizeSpreadsheetCell("+1+1")).toBe("'+1+1");
    expect(sanitizeSpreadsheetCell("-5")).toBe("'-5");
    expect(sanitizeSpreadsheetCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(sanitizeSpreadsheetCell(0)).toBe("0");
    expect(sanitizeSpreadsheetCell(false)).toBe("false");
    expect(sanitizeSpreadsheetCell(null)).toBe("");

    const csv = buildApplicantsCsv(
      [
        { key: "reg_no", label: "Registration Number" },
        { key: "answer_note", label: "Note" },
        { key: "answer_backlogs", label: "Backlogs" },
      ],
      [
        {
          reg_no: "2427030001",
          answer_note: "=HYPERLINK(\"http://evil\")",
          answer_backlogs: 0,
        },
      ],
    );
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain(",0");
  });
});
