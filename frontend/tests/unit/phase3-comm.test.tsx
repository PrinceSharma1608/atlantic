import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { http, HttpResponse } from "msw";
import { AnnouncementsView } from "@/features/announcements/components/AnnouncementsView";
import { HelpView } from "@/features/help/components/HelpView";
import { OffersView } from "@/features/offers/components/OffersView";
import { buildIcsContent, getIcsFilename } from "@/lib/utils/ics";
import { mockServer } from "@/mocks/server";

const pushMock = vi.fn();
const replaceMock = vi.fn();
let mockSearchParams = new URLSearchParams("");

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    replace: replaceMock,
    refresh: vi.fn(),
  }),
  usePathname: () => "/help",
  useSearchParams: () => mockSearchParams,
}));

function renderWithProviders(ui: React.ReactNode) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MotionConfig reducedMotion="always">{ui}</MotionConfig>
    </QueryClientProvider>,
  );
}

describe("Phase 3: Communication, Calendar, Offers & Help", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParams = new URLSearchParams("");
  });

  it("builds valid RFC 5455 .ics content and safe filenames", () => {
    const content = buildIcsContent({
      id: 42,
      type: "interview",
      title: "Acme, Inc.; Final Round",
      startsAt: "2026-12-18T09:30:00Z",
      endsAt: null,
      jobId: 101,
    });

    expect(content).toContain("BEGIN:VCALENDAR");
    expect(content).toContain("BEGIN:VEVENT");
    expect(content).toContain("UID:muj-atlantic-event-42@muj.manipal.edu");
    expect(content).toContain("DTSTART:20261218T093000Z");
    expect(content).toContain("DTEND:20261218T103000Z");
    expect(content).toContain("SUMMARY:Acme\\, Inc.\\; Final Round");
    expect(content).toContain("CATEGORIES:INTERVIEW");
    expect(content).toContain("END:VEVENT");
    expect(content).toContain("END:VCALENDAR");
    expect(
      getIcsFilename({
        id: 42,
        type: "interview",
        title: "Acme, Inc.; Final Round",
        startsAt: "2026-12-18T09:30:00Z",
        endsAt: null,
        jobId: 101,
      }),
    ).toBe("acme-inc-final-round.ics");
  });

  it("sanitizes unsafe scripts, event handlers, and javascript: links in announcements (XSS)", async () => {
    mockServer.use(
      http.get("/api/proxy/cycles", () =>
        HttpResponse.json([{ id: 2027, name: "Placement Cycle 2027-28", active: true }]),
      ),
      http.get("/api/proxy/announcements", () =>
        HttpResponse.json({
          count: 1,
          next: null,
          previous: null,
          results: [
            {
              id: 99,
              title: "Security Notice",
              pinned: true,
              posted_at: "2026-12-10T10:00:00Z",
              attachments: [{ name: "Bad.pdf", url: "javascript:alert(1)" }],
              body_html_safe:
                '<p>Safe notice <strong>content</strong><script>window.__xss=1;</script><img src="x" onerror="alert(2)" /><a href="javascript:alert(3)">Unsafe link</a><a href="https://jaipur.manipal.edu">Official portal</a></p>',
            },
          ],
        }),
      ),
    );

    const { container } = renderWithProviders(<AnnouncementsView />);

    expect(await screen.findByText("Security Notice")).toBeInTheDocument();
    expect(screen.getByText(/Safe notice/i)).toBeInTheDocument();
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img[onerror]")).toBeNull();

    const unsafeLinks = Array.from(container.querySelectorAll("a")).filter((a) =>
      (a.getAttribute("href") ?? "").toLowerCase().startsWith("javascript:"),
    );
    expect(unsafeLinks).toHaveLength(0);
    expect(screen.getByRole("link", { name: "Official portal" })).toHaveAttribute(
      "href",
      "https://jaipur.manipal.edu",
    );
  });

  it("requires confirmation dialog before accepting an offer", async () => {
    const user = userEvent.setup();
    let accepted = false;
    mockServer.use(
      http.get("/api/proxy/offers", () =>
        HttpResponse.json([
          {
            id: 77,
            company: "Atlassian",
            role: "Software Engineer",
            ctc_lpa: 28,
            status: accepted ? "accepted" : "pending",
            respond_by: "2026-12-20T18:00:00Z",
            terms_note: "Includes joining bonus.",
          },
        ]),
      ),
      http.post("/api/proxy/offers/77/accept", () => {
        accepted = true;
        return HttpResponse.json({
          id: 77,
          company: "Atlassian",
          role: "Software Engineer",
          ctc_lpa: 28,
          status: "accepted",
          respond_by: "2026-12-20T18:00:00Z",
          terms_note: "Includes joining bonus.",
        });
      }),
    );

    renderWithProviders(<OffersView />);

    expect(await screen.findByText("Atlassian")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Accept offer/i }));

    expect(
      await screen.findByText("Accept offer from Atlassian?"),
    ).toBeInTheDocument();
    expect(screen.getByText(/Under placement policy/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Confirm acceptance" }));

    await waitFor(() => {
      expect(screen.getByText(/Response recorded \(accepted\)/i)).toBeInTheDocument();
    });
  });

  it("prefills HelpView category and subject from URL query params and submits support request", async () => {
    const user = userEvent.setup();
    let postedPayload: Record<string, unknown> | null = null;
    mockSearchParams = new URLSearchParams(
      "category=academic_correction&subject=Correction+request%3A+CGPA",
    );

    mockServer.use(
      http.post("/api/proxy/support/requests", async ({ request }) => {
        postedPayload = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ id: 991 }, { status: 201 });
      }),
    );

    renderWithProviders(<HelpView />);

    expect(screen.getByRole("radio", { name: "Academic correction" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.getByLabelText("Subject")).toHaveValue("Correction request: CGPA");

    await user.type(
      screen.getByLabelText("Details"),
      "My semester 4 CGPA on ERP is 8.85 instead of 8.70.",
    );
    await user.click(screen.getAllByRole("button", { name: /Send support request/i })[0]!);

    await waitFor(() => {
      expect(postedPayload).toEqual({
        category: "academic_correction",
        subject: "Correction request: CGPA",
        message: "My semester 4 CGPA on ERP is 8.85 instead of 8.70.",
      });
    });
    expect(await screen.findByText("Ref: #991")).toBeInTheDocument();
  });
});
