import { describe, expect, it } from "vitest";
import { buildSubmitFeedbackPayload } from "@/features/app-admin/hooks/use-app-admin";
import { resolvePostLoginRoute } from "@/lib/auth/guards";
import { deriveOnboardingStep } from "@/lib/biodata/completeness";
import { signupEmailSchema } from "@/lib/validation/email";
import {
  buildApplicationDeclineOfferPayload,
  buildApplicationEditPayload,
  buildApplicationUpdatePayload,
  buildApplicationWithdrawPayload,
} from "@/features/applications/hooks/use-applications";
import { buildCorrectionPayload } from "@/features/corrections/hooks/use-corrections";
import {
  buildConfirmPlacementsPayload,
  buildOfferDeclinedPayload,
  buildTpoAnnouncementPayload,
  buildTpoProfilePatchPayload,
  buildTpoReportPayload,
  canCompleteJob,
} from "@/features/tpo/hooks/use-tpo-admin";

describe("Guide v2 payload builders and guards", () => {
  it("builds application EDIT, WITHDRAW, and update payloads", () => {
    expect(buildApplicationEditPayload({ q1: "Yes" })).toEqual({
      action: "EDIT",
      answers: { q1: "Yes" },
    });
    expect(buildApplicationWithdrawPayload()).toEqual({ action: "WITHDRAW" });
    expect(buildApplicationUpdatePayload("upd_1", { github: "https://github.com/test" })).toEqual({
      update_id: "upd_1",
      answers: { github: "https://github.com/test" },
    });
  });

  it("builds student correction request payloads for SGPA, backlogs, and personal fields", () => {
    expect(
      buildCorrectionPayload({
        reason: "Re-evaluation updated",
        fieldKey: "sgpa",
        proposedValue: "8.95",
        semester: 4,
      }),
    ).toEqual({
      reason: "Re-evaluation updated",
      changes: { semester_results: [{ semester: 4, sgpa: 8.95 }] },
    });

    expect(
      buildCorrectionPayload({
        reason: "Cleared backlog",
        fieldKey: "active_backlogs",
        proposedValue: "0",
      }),
    ).toEqual({
      reason: "Cleared backlog",
      changes: { active_backlogs: 0 },
    });
  });

  it("enforces TPO Complete guard until all SELECTED applicants are PLACED or OFFER_DECLINED", () => {
    expect(canCompleteJob([{ reg_no: "2400000001", status: "SELECTED" }])).toBe(false);
    expect(
      canCompleteJob([
        { reg_no: "2400000001", status: "PLACED" },
        { reg_no: "2400000002", status: "OFFER_DECLINED" },
        { reg_no: "2400000003", status: "REJECTED" },
      ]),
    ).toBe(true);
  });

  it("builds OFFER_DECLINED and confirm placements payloads without extra round keys", () => {
    const declined = buildOfferDeclinedPayload(["2400000001"]);
    expect(declined).toEqual({ reg_nos: ["2400000001"], status: "OFFER_DECLINED" });
    expect("round_id" in declined).toBe(false);
    expect("reject_remaining" in declined).toBe(false);

    expect(
      buildConfirmPlacementsPayload([
        { regNo: "2400000001", ctc: 1400000, stipend: 40000 },
      ]),
    ).toEqual({
      placements: [{ reg_no: "2400000001", ctc: 1400000, stipend: 40000 }],
    });
  });

  it("builds TPO profile PATCH payloads cleanly for RESOLVED vs REJECTED", () => {
    expect(
      buildTpoProfilePatchPayload({
        requestId: 12,
        status: "RESOLVED",
        changes: { active_backlogs: 0 },
        cgpaVerified: true,
        remark: "Verified against transcript",
      }),
    ).toEqual({
      request_id: 12,
      status: "RESOLVED",
      changes: { active_backlogs: 0 },
      cgpa_verified: true,
      remark: "Verified against transcript",
    });

    const rejected = buildTpoProfilePatchPayload({
      requestId: 12,
      status: "REJECTED",
      changes: { active_backlogs: 0 },
      cgpaVerified: true,
      remark: "Grade sheet unreadable",
    });
    expect(rejected).toEqual({
      request_id: 12,
      status: "REJECTED",
      remark: "Grade sheet unreadable",
    });
    expect("changes" in rejected).toBe(false);
    expect("cgpa_verified" in rejected).toBe(false);
  });

  it("builds TPO reports and store-only announcement payloads", () => {
    expect(
      buildTpoReportPayload({
        filters: { placed: true, min_cgpa: 7.5 },
        groupBy: "degree",
      }),
    ).toEqual({
      filters: { placed: true, min_cgpa: 7.5 },
      group_by: "degree",
    });

    expect(
      buildTpoAnnouncementPayload({
        title: "PPT Schedule",
        message: "Hall 1 at 4 PM",
        recipients: { scope: "ALL" },
      }),
    ).toEqual({
      title: "PPT Schedule",
      message: "Hall 1 at 4 PM",
      recipients: { scope: "ALL" },
    });
  });

  it("completes onboarding without documents when fileManagerReady is false and routes to /home", () => {
    const personal = {
      regNo: "2400000001",
      name: "Disha Chopra",
      email: "disha.2427030215@muj.manipal.edu",
      personalEmail: "disha@gmail.com",
      phoneNo: "9876543210",
      whatsappNo: null,
      dateOfBirth: "2006-01-01",
      gender: "Female",
      aadhaarNo: null,
      panNo: null,
    };
    const academic = {
      regNo: "2400000001",
      programId: 1,
      degreeId: 1,
      degreeCode: "BTECH",
      degreeName: "B.Tech",
      specialization: "CSE",
      mode: "Regular",
      admissionYear: 2024,
      graduationYear: 2028,
      cgpa: null,
      activeBacklogs: 0,
      totalBacklogs: 0,
      lateralEntry: false,
      educationGapYears: 0,
      profileVerified: 0,
      verifiedAt: null,
      semesterResults: [{ semester: 1, sgpa: 8.8 }],
    };

    expect(
      deriveOnboardingStep({
        personal,
        academic,
        qualifications: [],
        resumes: [],
        fileManagerReady: false,
      }),
    ).toBe("complete");

    expect(
      deriveOnboardingStep({
        personal,
        academic,
        qualifications: [],
        resumes: [],
        fileManagerReady: true,
      }),
    ).toBe(2);

    expect(
      resolvePostLoginRoute({
        role: "student",
        mustChangePassword: false,
        onboardingComplete: true,
      }),
    ).toBe("/home");
  });

  it("supports staff signup emails, Admin routing, DECLINE_OFFER, and feedback payload builder", () => {
    expect(signupEmailSchema.safeParse("priya@jaipur.manipal.edu").success).toBe(true);
    expect(signupEmailSchema.safeParse("riya.2312345678@muj.manipal.edu").success).toBe(true);
    expect(buildApplicationDeclineOfferPayload()).toEqual({ action: "DECLINE_OFFER" });

    expect(
      resolvePostLoginRoute({
        role: "tpo",
        staffRole: "Admin",
        mustChangePassword: false,
        onboardingComplete: true,
      }),
    ).toBe("/app-admin");

    expect(
      buildSubmitFeedbackPayload({
        type: "ISSUE",
        title: "  Resume failed  ",
        message: "  Error 500  ",
        pagePath: "/profile?tab=resumes",
      }),
    ).toEqual({
      type: "ISSUE",
      title: "Resume failed",
      message: "Error 500",
      page_path: "/profile",
    });
  });
});
