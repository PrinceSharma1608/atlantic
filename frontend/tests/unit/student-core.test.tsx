import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MotionConfig } from "framer-motion";
import { JobCard } from "@/components/domain/JobCard";
import { StageTimeline } from "@/components/domain/StageTimeline";
import { ResumeCard } from "@/features/resumes/components/ResumeCard";

describe("Phase 2 domain components", () => {
  it("renders JobCard using isApplicationOpen and INR-to-LPA CTC formatting", () => {
    render(
      <MotionConfig reducedMotion="always">
        <JobCard
          job={{
            jobId: 1,
            companyName: "Nimbus Data",
            jobTitle: "SDE Intern",
            jobDescription: "Telemetry services",
            ctc: 1800000,
            jobDetails: { location: "Bangalore", employment_type: "Internship + PPO" },
            eligibilityCriteria: { minCgpa: 7.5 },
            applicationFields: [],
            recruitmentTimeline: [{ roundId: 10, name: "DSA" }],
            updates: [],
            opensAt: "2026-12-01T09:00:00+05:30",
            closesAt: "2027-12-25T23:59:00+05:30",
            status: "PUBLISHED",
            createdAt: "2026-12-10T10:00:00+05:30",
            updatedAt: "2026-12-10T10:00:00+05:30",
            isApplicationOpen: true,
          }}
        />
      </MotionConfig>,
    );

    expect(screen.getByText("Nimbus Data")).toBeInTheDocument();
    expect(screen.getByText("SDE Intern")).toBeInTheDocument();
    expect(screen.getByText("₹18.00 LPA")).toBeInTheDocument();
    expect(screen.getByText("Open")).toBeInTheDocument();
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

  it("renders Sprint 02 ResumeCard with file metadata, open resume action, and delete button", () => {
    render(
      <MotionConfig reducedMotion="always">
        <QueryClientProvider client={new QueryClient()}>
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
        </QueryClientProvider>
      </MotionConfig>,
    );

    expect(screen.getByText("Resume_Prince.pdf")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Open resume/i })).toBeEnabled();
    expect(screen.getByRole("button", { name: /Delete Resume_Prince\.pdf/i })).toBeEnabled();
  });
});
