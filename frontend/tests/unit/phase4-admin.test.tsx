import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { http, HttpResponse } from "msw";
import { AdminImportsView } from "@/features/admin/components/AdminImportsView";
import { AdminStudentsView } from "@/features/admin/components/AdminStudentsView";
import { evaluateRouteGuard } from "@/lib/auth/guards";
import { mockServer } from "@/mocks/server";

const replaceMock = vi.fn();
const pushMock = vi.fn();
let mockSearchParams = new URLSearchParams("");

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    replace: replaceMock,
    refresh: vi.fn(),
  }),
  usePathname: () => "/admin/students",
  useSearchParams: () => mockSearchParams,
}));

function makeJwt(payload: object): string {
  const encode = (v: object) =>
    btoa(JSON.stringify(v)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.sig`;
}

function renderWithProviders(ui: React.ReactNode) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MotionConfig reducedMotion="always">{ui}</MotionConfig>
    </QueryClientProvider>,
  );
}

describe("Phase 4: Admin Shell Guards, Excel Import & Student Directory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParams = new URLSearchParams("");
  });

  it("blocks student role from /admin/* routes and keeps tpo role out of student /home", () => {
    const now = 1_700_000_000;
    const studentToken = makeJwt({ user_id: "2400000001", role: "student", exp: now + 3600 });
    const tpoToken = makeJwt({ user_id: "TPO0000001", role: "tpo", exp: now + 3600 });

    expect(evaluateRouteGuard("/admin/imports", "", studentToken, now)).toEqual({
      action: "redirect",
      location: "/home",
    });
    expect(evaluateRouteGuard("/admin/students", "", studentToken, now)).toEqual({
      action: "redirect",
      location: "/home",
    });
    expect(evaluateRouteGuard("/admin/imports", "", tpoToken, now)).toEqual({ action: "allow" });
    expect(evaluateRouteGuard("/admin/students", "", tpoToken, now)).toEqual({ action: "allow" });
    expect(evaluateRouteGuard("/home", "", tpoToken, now)).toEqual({
      action: "redirect",
      location: "/admin/dashboard",
    });
  });

  it("requires dry-run preview with row-level errors before committing academic import", async () => {
    const user = userEvent.setup();
    const dryRunCalls: string[] = [];

    mockServer.use(
      http.get("/api/proxy/admin/imports", () => HttpResponse.json([])),
      http.post("/api/proxy/admin/imports/academics", ({ request }) => {
        const dryRun = new URL(request.url).searchParams.get("dry_run") ?? "true";
        dryRunCalls.push(dryRun);
        if (dryRun === "true") {
          return HttpResponse.json({
            dry_run: true,
            file_name: "sem4_sync.csv",
            rows_total: 2,
            rows_valid: 1,
            rows_invalid: 1,
            mapped_columns: ["reg_no", "cgpa", "active_backlogs", "total_backlogs", "sem4_sgpa"],
            errors: [
              {
                row: 3,
                reg_no: "2499999999",
                column: "reg_no",
                message: "No student profile found for reg_no 2499999999.",
              },
            ],
            changes: [{ reg_no: "2400000001", field: "cgpa", previous: 8.7, next: 8.95 }],
            preview_rows: [
              {
                reg_no: "2400000001",
                cgpa: 8.95,
                active_backlogs: 0,
                total_backlogs: 0,
                semesters: [{ semester: 4, sgpa: 9.1 }],
                qualifications: [
                  {
                    type: "10th",
                    institution: "DPS Jaipur",
                    board: "CBSE",
                    percentage: 93.6,
                    cgpa: null,
                    scale: null,
                    verified: true,
                  },
                ],
              },
            ],
          });
        }
        return HttpResponse.json({
          dry_run: false,
          import_id: 205,
          file_name: "sem4_sync.csv",
          rows_total: 2,
          rows_updated: 1,
          created_at: "2026-12-13T10:00:00Z",
        });
      }),
    );

    const { container } = renderWithProviders(<AdminImportsView />);

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const csvFile = new File(
      ["reg_no,cgpa,active_backlogs,total_backlogs,sem4_sgpa\n2400000001,8.95,0,0,9.10"],
      "sem4_sync.csv",
      { type: "text/csv" },
    );
    await user.upload(fileInput, csvFile);

    await user.click(screen.getByRole("button", { name: /Run dry-run preview/i }));

    expect(await screen.findByText(/Dry-Run Preview: sem4_sync\.csv/i)).toBeInTheDocument();
    expect(screen.getByText(/No student profile found for reg_no 2499999999/i)).toBeInTheDocument();
    expect(dryRunCalls).toEqual(["true"]);

    await user.click(screen.getByRole("button", { name: /Confirm & commit valid rows/i }));
    await waitFor(() => expect(dryRunCalls).toEqual(["true", "false"]));
    expect(await screen.findByText(/Academic Records Committed/i)).toBeInTheDocument();
  });

  it("renders server-paginated students with profile_verified and saves TPO flag updates", async () => {
    const user = userEvent.setup();
    let flaggedSaved = false;

    mockServer.use(
      http.get("/api/proxy/admin/students", () =>
        HttpResponse.json({
          count: 1,
          next: null,
          previous: null,
          results: [
            {
              reg_no: "2400000001",
              full_name: "Prince Sharma",
              muj_email: "demo.2400000001@muj.manipal.edu",
              degree: { code: "BTECH", name: "Bachelor of Technology", level: "UG" },
              specialization: "CSE",
              mode: "Regular",
              current_semester: 4,
              admission_year: 2024,
              graduation_year: 2028,
              cgpa: 8.7,
              active_backlogs: 0,
              total_backlogs: 0,
              lateral_entry: false,
              education_gap_years: 0,
              profile_verified: true,
              verified_at: "2026-12-01T10:00:00Z",
              semesters: [{ semester: 4, sgpa: 8.55 }],
              qualifications: [
                {
                  id: 1,
                  type: "10th",
                  institution: "DPS Jaipur",
                  board: "CBSE",
                  percentage: 93.6,
                  cgpa: null,
                  scale: null,
                  verified: true,
                },
              ],
              flag: {
                is_flagged: flaggedSaved,
                comment: flaggedSaved ? "Check marksheet" : "",
              },
            },
          ],
        }),
      ),
      http.patch("/api/proxy/admin/students/2400000001/flag", async () => {
        flaggedSaved = true;
        return HttpResponse.json({
          reg_no: "2400000001",
          full_name: "Prince Sharma",
          muj_email: "demo.2400000001@muj.manipal.edu",
          degree: { code: "BTECH", name: "Bachelor of Technology", level: "UG" },
          specialization: "CSE",
          mode: "Regular",
          current_semester: 4,
          admission_year: 2024,
          graduation_year: 2028,
          cgpa: 8.7,
          active_backlogs: 0,
          total_backlogs: 0,
          lateral_entry: false,
          education_gap_years: 0,
          profile_verified: true,
          verified_at: "2026-12-01T10:00:00Z",
          semesters: [{ semester: 4, sgpa: 8.55 }],
          qualifications: [],
          flag: { is_flagged: true, comment: "Check marksheet" },
        });
      }),
    );

    renderWithProviders(<AdminStudentsView />);

    expect(await screen.findByText("Prince Sharma")).toBeInTheDocument();
    expect(screen.getByText("Verified")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Inspect/i }));
    expect(await screen.findByText(/TPO Flag Controls/i)).toBeInTheDocument();
    await user.click(screen.getByLabelText(/Flag this student record/i));
    await user.type(screen.getByLabelText("Review comment"), "Check marksheet");
    await user.click(screen.getByRole("button", { name: "Save flag status" }));

    await waitFor(() => expect(flaggedSaved).toBe(true));
  });
});
