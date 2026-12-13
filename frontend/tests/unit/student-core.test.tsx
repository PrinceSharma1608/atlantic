import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { MotionConfig } from "framer-motion";
import { EligibilityPanel } from "@/components/domain/EligibilityPanel";
import { StageTimeline } from "@/components/domain/StageTimeline";
import { ResumeCard } from "@/features/resumes/components/ResumeCard";

describe("Phase 2 domain components", () => {
  it("renders per-rule eligibility pass/fail comparisons", () => {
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
        profile={{
          id: 1,
          fullName: "Prince Sharma",
          gender: "male",
          mujEmail: "demo.2400000001@muj.manipal.edu",
          personalEmail: "p@gmail.com",
          phone: "9876543210",
          registrationNumber: "2400000001",
          program: "BTECH",
          specialization: "CSE",
          currentSemester: 4,
          passoutYear: 2028,
          tenthPercentage: 93.6,
          twelfthPercentage: 86.4,
          linkedinUrl: "",
          githubUrl: "",
          portfolioUrl: "",
          flag: { isFlagged: false, comment: "" },
          profileStatus: "verified",
        }}
        academics={{
          cgpa: 8.7,
          ongoingBacklogs: 0,
          totalBacklogs: 0,
          updatedForSemester: 4,
          updatedAt: "2026-12-01T10:00:00Z",
          semesters: [],
        }}
      />,
    );

    expect(screen.getByText("Requires CGPA ≥ 9.00 (yours: 8.70)")).toBeInTheDocument();
    expect(screen.getByText("Minimum CGPA")).toBeInTheDocument();
    expect(screen.getByText("(Yours: 8.70)")).toBeInTheDocument();
    expect(screen.getByText("Active backlogs")).toBeInTheDocument();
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

  it("reveals ResumeCard warnings when warning chip is clicked", async () => {
    const user = userEvent.setup();
    render(
      <MotionConfig reducedMotion="always">
        <TooltipProvider>
          <ResumeCard
            resume={{
              id: 1,
              name: "Resume_Prince.pdf",
              createdAt: "2026-12-01T10:00:00Z",
              isPrimary: true,
              warnings: ["Missing portfolio link"],
              sizeBytes: 184_000,
            }}
            onSetPrimary={vi.fn()}
            onDelete={vi.fn()}
            onFetchSignedUrl={vi.fn(async () => "https://example.invalid/r.pdf")}
          />
        </TooltipProvider>
      </MotionConfig>,
    );

    expect(screen.getByText("Primary")).toBeInTheDocument();
    const warnBtn = screen.getByRole("button", { name: /Resume warnings:/i });
    await user.click(warnBtn);
    expect(screen.getByText("Missing portfolio link")).toBeInTheDocument();
  });
});
