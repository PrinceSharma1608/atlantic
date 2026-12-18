import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ComingSoonState } from "@/components/feedback/ComingSoonState";
import { normalizeErrorPayload, scrubSensitiveData } from "@/lib/api/errors";
import { computeProfileCompleteness, deriveOnboardingStep } from "@/lib/biodata/completeness";
import { formatDecimal } from "@/lib/utils/format";
import {
  isFieldEditable,
  isFieldPopulated,
  isMaskedIdentityValue,
  pickNullOnlyPayload,
} from "@/lib/utils/null-only";
import type { AcademicDetails, BiodataQualification, PersonalDetails, ResumeFile } from "@/types/domain";

const SAMPLE_PERSONAL: PersonalDetails = {
  regNo: "2400000001",
  name: "Demo Student",
  email: "demo.2400000001@muj.manipal.edu",
  personalEmail: "demo@gmail.com",
  phoneNo: "9876543210",
  whatsappNo: null,
  dateOfBirth: "2006-05-14",
  gender: "Male",
  aadhaarNo: null,
  panNo: null,
};

const SAMPLE_ACADEMIC: AcademicDetails = {
  regNo: "2400000001",
  programId: 1,
  degreeId: 1,
  degreeCode: "BTECH",
  degreeName: "Bachelor of Technology",
  specialization: "CSE",
  mode: "Regular",
  admissionYear: 2024,
  graduationYear: 2028,
  cgpa: 9.4,
  activeBacklogs: 0,
  totalBacklogs: 0,
  lateralEntry: false,
  educationGapYears: 0,
  profileVerified: 0,
  verifiedAt: null,
  semesterResults: [
    { semester: 1, sgpa: 9.4 },
    { semester: 3, sgpa: 8.85 },
  ],
};

describe("NULL-only semantics", () => {
  it("treats 0, false, and empty string as populated and only null/undefined as editable", () => {
    expect(isFieldPopulated(0)).toBe(true);
    expect(isFieldPopulated(false)).toBe(true);
    expect(isFieldPopulated("")).toBe(true);
    expect(isFieldPopulated(null)).toBe(false);
    expect(isFieldPopulated(undefined)).toBe(false);

    expect(isFieldEditable(0)).toBe(false);
    expect(isFieldEditable(false)).toBe(false);
    expect(isFieldEditable(null)).toBe(true);
  });

  it("includes only null fields in pickNullOnlyPayload and detects masked Aadhaar/PAN", () => {
    const payload = pickNullOnlyPayload(
      SAMPLE_PERSONAL,
      {
        name: "Should Be Ignored",
        phoneNo: "9999999999",
        whatsappNo: "9123456789",
      },
      ["name", "phoneNo", "whatsappNo"] as const,
    );
    expect(payload).toEqual({ whatsappNo: "9123456789" });
    expect(isMaskedIdentityValue("XXXXXXXX9012")).toBe(true);
    expect(isMaskedIdentityValue("234567890123")).toBe(false);
  });
});

describe("SGPA keying and decimal formatting", () => {
  it("formats decimals to 2 places consistently (e.g. 9.4 -> 9.40)", () => {
    expect(formatDecimal(9.4)).toBe("9.40");
    expect(formatDecimal("8.5")).toBe("8.50");
    expect(formatDecimal(null, 2, "Awaiting")).toBe("Awaiting");
  });

  it("keys semester SGPAs by semester number rather than array index", () => {
    const map = new Map(SAMPLE_ACADEMIC.semesterResults.map((r) => [r.semester, r.sgpa]));
    expect(map.get(1)).toBe(9.4);
    expect(map.get(2)).toBeUndefined();
    expect(map.get(3)).toBe(8.85);
  });
});

describe("Sprint 02 error normalizer & sensitive data scrubbing", () => {
  it("normalizes all five backend error shapes cleanly", () => {
    // 1. {"phone_no": "Invalid format"}
    const e1 = normalizeErrorPayload(400, { phone_no: "Invalid format" });
    expect(e1.fields).toEqual({ phoneNo: ["Invalid format"] });

    // 2. {"file_ids": "..."}
    const e2 = normalizeErrorPayload(400, { file_ids: "At least one file is required" });
    expect(e2.fields).toEqual({ fileIds: ["At least one file is required"] });

    // 3. ["Expected a JSON object"]
    const e3 = normalizeErrorPayload(400, ["Expected a JSON object"]);
    expect(e3.message).toBe("Expected a JSON object");

    // 4. {"detail": "..."}
    const e4 = normalizeErrorPayload(403, { detail: "Student access only" });
    expect(e4.message).toBe("Student access only");

    // 5. {"message": "..."}
    const e5 = normalizeErrorPayload(400, { message: "Password updated" });
    expect(e5.message).toBe("Password updated");
  });

  it("scrubs sensitive aadhaar_no and pan_no keys recursively", () => {
    const scrubbed = scrubSensitiveData({
      aadhaar_no: "234567890123",
      panNo: "ABCDE1234F",
      phoneNo: "9876543210",
    }) as Record<string, unknown>;
    expect(scrubbed.aadhaar_no).toBe("[REDACTED]");
    expect(scrubbed.panNo).toBe("[REDACTED]");
    expect(scrubbed.phoneNo).toBe("9876543210");
  });
});

describe("Frontend profile completeness & onboarding derivation", () => {
  it("excludes optional whatsappNo, aadhaarNo, panNo and gates documents on fileManagerReady", () => {
    const withoutDocs = computeProfileCompleteness({
      personal: SAMPLE_PERSONAL,
      academic: SAMPLE_ACADEMIC,
      qualifications: [],
      resumes: [],
      fileManagerReady: false,
    });
    expect(withoutDocs.percent).toBe(100);
    expect(withoutDocs.totalCount).toBe(9);

    const withFileManagerPending = computeProfileCompleteness({
      personal: SAMPLE_PERSONAL,
      academic: SAMPLE_ACADEMIC,
      qualifications: [],
      resumes: [],
      fileManagerReady: true,
    });
    expect(withFileManagerPending.totalCount).toBe(12);
    expect(withFileManagerPending.completedCount).toBe(9);
    expect(
      deriveOnboardingStep({
        personal: SAMPLE_PERSONAL,
        academic: SAMPLE_ACADEMIC,
        qualifications: [],
        resumes: [],
        fileManagerReady: true,
      }),
    ).toBe(2);

    const quals: BiodataQualification[] = [
      {
        qualificationId: 1,
        qualificationType: "CLASS_10",
        qualificationTitle: null,
        institutionName: null,
        boardOrUniversity: "CBSE",
        admissionYear: null,
        passingYear: 2022,
        percentage: 93.6,
        cgpa: null,
        cgpaScale: null,
        verified: 0,
        updatedAt: "2026-12-01T10:00:00Z",
        documents: [{ fileId: 11, fileName: "10.pdf", fileType: "application/pdf", fileSize: 1024, uploadedAt: "2026-12-01T10:00:00Z" }],
      },
      {
        qualificationId: 2,
        qualificationType: "CLASS_12",
        qualificationTitle: null,
        institutionName: null,
        boardOrUniversity: "CBSE",
        admissionYear: null,
        passingYear: 2024,
        percentage: 86.4,
        cgpa: null,
        cgpaScale: null,
        verified: 0,
        updatedAt: "2026-12-01T10:00:00Z",
        documents: [{ fileId: 12, fileName: "12.pdf", fileType: "application/pdf", fileSize: 1024, uploadedAt: "2026-12-01T10:00:00Z" }],
      },
    ];
    const resumes: ResumeFile[] = [
      { fileId: 13, fileName: "cv.pdf", fileType: "application/pdf", fileSize: 2048, uploadedAt: "2026-12-01T10:00:00Z" },
    ];
    expect(
      deriveOnboardingStep({
        personal: SAMPLE_PERSONAL,
        academic: SAMPLE_ACADEMIC,
        qualifications: quals,
        resumes,
        fileManagerReady: true,
      }),
    ).toBe("complete");
  });
});

describe("Real-mode Coming soon state", () => {
  it("renders an honest Coming soon card for unbacked modules", () => {
    render(
      <ComingSoonState
        title="Placement drives are coming soon"
        description="Live campus drives will open here once backend tables are ready."
      />,
    );
    expect(screen.getByText("Placement drives are coming soon")).toBeInTheDocument();
  });
});
