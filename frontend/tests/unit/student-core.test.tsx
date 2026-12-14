import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MotionConfig } from "framer-motion";
import { EligibilityPanel } from "@/components/domain/EligibilityPanel";
import { StageTimeline } from "@/components/domain/StageTimeline";
import { ResumeCard } from "@/features/resumes/components/ResumeCard";

describe("Phase 2 domain components", () => {
  it("renders per-rule eligibility pass/fail comparisons using Sprint 02 biodata fields", () => {
    render(
      <EligibilityPanel
        eligibility={{
          eligible: false,
          reasons: ["Requires CGPA ≥ 9.00 (yours: 8.70)"],
        }}
        rules={{
          minCgpa: 9.0,
          maxBacklogs: 0,
          branches: ["CSE", "IT"],
          batches: [2028],
          min10th: 75,
          min12th: 75,
        }}
        academics={{
          regNo: "2400000001",
          programId: 1,
          degreeId: 1,
          degreeCode: "BTECH",
          degreeName: "Bachelor of Technology",
          specialization: "CSE",
          mode: "Regular",
          admissionYear: 2024,
          graduationYear: 2028,
          cgpa: 8.7,
          activeBacklogs: 0,
          totalBacklogs: 0,
          lateralEntry: false,
          educationGapYears: 0,
          profileVerified: 1,
          verifiedAt: "2026-12-01T10:00:00Z",
          semesterResults: [{ semester: 1, sgpa: 8.7 }],
        }}
        qualifications={[
          {
            qualificationId: 1,
            qualificationType: "CLASS_10",
            qualificationTitle: "Secondary",
            institutionName: "DPS Jaipur",
            boardOrUniversity: "CBSE",
            admissionYear: 2021,
            passingYear: 2022,
            percentage: 93.6,
            cgpa: null,
            cgpaScale: null,
            verified: 1,
            updatedAt: "2026-12-01T10:00:00Z",
            documents: [],
          },
          {
            qualificationId: 2,
            qualificationType: "CLASS_12",
            qualificationTitle: "Senior Secondary",
            institutionName: "DPS Jaipur",
            boardOrUniversity: "CBSE",
            admissionYear: 2023,
            passingYear: 2024,
            percentage: 86.4,
            cgpa: null,
            cgpaScale: null,
            verified: 1,
            updatedAt: "2026-12-01T10:00:00Z",
            documents: [],
          },
        ]}
      />,
    );

    expect(screen.getByText("Requires CGPA ≥ 9.00 (yours: 8.70)")).toBeInTheDocument();
    expect(screen.getByText("Minimum CGPA")).toBeInTheDocument();
    expect(screen.getByText("(Yours: 8.70)")).toBeInTheDocument();
    expect(screen.getByText("Active backlogs")).toBeInTheDocument();
    expect(screen.getByText("(Yours: 93.6%)")).toBeInTheDocument();
  });

  it("renders StageTimeline milestones with scheduled dates", () => {
    render(
      <StageTimeline
        stages={[
          { name: "Applied", status: "passed", scheduledAt: "2026-12-02T10:00:00Z" },
          { name: "Technical Interview", status: "scheduled", scheduledAt: "2026-12-16T11:00:00Z" },
          { name: "HR Discussion", status: "pending", scheduledAt: null },
        ]}
      />,
    );

    expect(screen.getByText("Applied")).toBeInTheDocument();
    expect(screen.getByText("Technical Interview")).toBeInTheDocument();
    expect(screen.getByText("HR Discussion")).toBeInTheDocument();
  });

  it("renders Sprint 02 ResumeCard with file metadata, disabled Coming soon download, and delete button", () => {
    render(
      <MotionConfig reducedMotion="always">
        <ResumeCard
          resume={{
            fileId: 1,
            fileName: "Resume_Prince.pdf",
            fileType: "application/pdf",
            fileSize: 184_000,
            uploadedAt: "2026-12-01T10:00:00Z",
          }}
          onDelete={vi.fn()}
        />
      </MotionConfig>,
    );

    expect(screen.getByText("Resume_Prince.pdf")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Coming soon/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Delete Resume_Prince\.pdf/i })).toBeEnabled();
  });
});
