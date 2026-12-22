import { delay, HttpResponse, http } from "msw";
import { getMockDb } from "@/mocks/data/seed";
import { findAccountFromAuthHeader } from "./accounts";
import { getScopedStudentState } from "./scope";

async function mockDelay() {
  if (process.env.NODE_ENV === "test") return;
  await delay(140);
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function requireTpo(request: Request) {
  const account = findAccountFromAuthHeader(request);
  if (!account) {
    return { error: HttpResponse.json({ message: "Unauthorized" }, { status: 401 }) };
  }
  if (account.role !== "tpo") {
    return { error: HttpResponse.json({ detail: "TPO Admin access only" }, { status: 403 }) };
  }
  return { account };
}

function requireStudent(request: Request) {
  const account = findAccountFromAuthHeader(request);
  if (!account) {
    return { error: HttpResponse.json({ message: "Unauthorized" }, { status: 401 }) };
  }
  if (account.role !== "student") {
    return { error: HttpResponse.json({ detail: "Student access only" }, { status: 403 }) };
  }
  return { account };
}

export function createTpoAdminHandlers(baseUrl: string) {
  return [
    // TPO: GET /api/tpo/correction-requests/
    http.get(`${baseUrl}/api/tpo/correction-requests/`, async ({ request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;

      const url = new URL(request.url);
      const statusFilter = url.searchParams.get("status");
      const regNoFilter = url.searchParams.get("reg_no")?.trim();
      const reqIdFilter = url.searchParams.get("request_id");
      const limit = Number(url.searchParams.get("limit") ?? 50);
      const offset = Number(url.searchParams.get("offset") ?? 0);

      const db = getMockDb();
      let list = [...db.correctionRequests];
      if (statusFilter) list = list.filter((r) => r.status === statusFilter);
      if (regNoFilter) list = list.filter((r) => r.reg_no === regNoFilter);
      if (reqIdFilter) list = list.filter((r) => r.request_id === Number(reqIdFilter));

      return HttpResponse.json({
        count: list.length,
        limit,
        offset,
        requests: list.slice(offset, offset + limit),
      });
    }),

    // TPO: GET /api/tpo/students/:regNo/profile/
    http.get(`${baseUrl}/api/tpo/students/:regNo/profile/`, async ({ params, request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;

      const regNo = String(params.regNo ?? "");
      const db = getMockDb();
      const account = db.accounts.find((a) => a.id === regNo && a.role === "student");
      if (!account) {
        return HttpResponse.json({ detail: "Student not found" }, { status: 404 });
      }
      const scoped = getScopedStudentState(db, account);
      return HttpResponse.json({
        reg_no: regNo,
        email: account.email,
        personal: {
          name: scoped.personal.name,
          personal_email: scoped.personal.personal_email,
          phone_no: scoped.personal.phone_no,
          whatsapp_no: scoped.personal.whatsapp_no,
          date_of_birth: scoped.personal.date_of_birth,
          gender: scoped.personal.gender,
        },
        academic: scoped.academic,
        qualifications: scoped.qualifications,
      });
    }),

    // TPO: PATCH /api/tpo/students/:regNo/profile/
    http.patch(`${baseUrl}/api/tpo/students/:regNo/profile/`, async ({ params, request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;

      const regNo = String(params.regNo ?? "");
      const db = getMockDb();
      const account = db.accounts.find((a) => a.id === regNo && a.role === "student");
      if (!account) {
        return HttpResponse.json({ detail: "Student not found" }, { status: 404 });
      }

      const raw = (await request.json().catch(() => null)) as {
        request_id?: number;
        status?: "RESOLVED" | "REJECTED";
        changes?: Record<string, unknown>;
        cgpa_verified?: boolean;
        remark?: string;
      } | null;

      if (!raw || !isPlainObject(raw)) {
        return HttpResponse.json({ message: "Invalid JSON payload" }, { status: 400 });
      }

      if (raw.status === "REJECTED") {
        if (!raw.remark || !raw.remark.trim()) {
          return HttpResponse.json({ remark: "Remark is required when rejecting" }, { status: 400 });
        }
        if (raw.changes || raw.cgpa_verified !== undefined) {
          return HttpResponse.json(
            { message: "changes and cgpa_verified cannot be sent with REJECTED" },
            { status: 400 },
          );
        }
      }

      const scoped = getScopedStudentState(db, account);
      if (raw.status !== "REJECTED") {
        if (isPlainObject(raw.changes)) {
          const personalFields = [
            "name",
            "personal_email",
            "phone_no",
            "whatsapp_no",
            "date_of_birth",
            "gender",
          ] as const;
          for (const key of personalFields) {
            if (key in raw.changes) {
              (scoped.personal as unknown as Record<string, unknown>)[key] = raw.changes[key];
            }
          }
          if (Array.isArray(raw.changes.semester_results)) {
            for (const entry of raw.changes.semester_results as Array<{
              semester: number;
              sgpa: number | null;
            }>) {
              const existing = scoped.academic.semester_results.find(
                (s) => s.semester === entry.semester,
              );
              if (existing) {
                existing.sgpa = entry.sgpa;
              } else {
                scoped.academic.semester_results.push({
                  semester: entry.semester,
                  sgpa: entry.sgpa,
                });
              }
            }
          }
          if (typeof raw.changes.active_backlogs === "number") {
            scoped.academic.active_backlogs = raw.changes.active_backlogs;
          }
          if (typeof raw.changes.total_backlogs === "number") {
            scoped.academic.total_backlogs = raw.changes.total_backlogs;
          }
          // Recompute simple average CGPA when semesters exist
          const validSgpas = scoped.academic.semester_results
            .map((s) => s.sgpa)
            .filter((v): v is number => typeof v === "number");
          if (validSgpas.length > 0) {
            const avg = validSgpas.reduce((a, b) => a + b, 0) / validSgpas.length;
            scoped.academic.cgpa = Number(avg.toFixed(2));
          }
        }
        if (typeof raw.cgpa_verified === "boolean") {
          scoped.academic.profile_verified = raw.cgpa_verified ? 1 : 0;
          scoped.academic.verified_at = raw.cgpa_verified ? new Date().toISOString() : null;
        }
      }

      if (raw.request_id) {
        const reqItem = db.correctionRequests.find((r) => r.request_id === raw.request_id);
        if (reqItem) {
          reqItem.status = raw.status ?? "RESOLVED";
          reqItem.resolved_at = new Date().toISOString();
          reqItem.resolved_by = auth.account.id;
          reqItem.remark = raw.remark ?? null;
        }
      }

      return HttpResponse.json({
        message: raw.status === "REJECTED" ? "Correction request rejected" : "Student profile updated",
        reg_no: regNo,
        request_id: raw.request_id ?? null,
        status: raw.status ?? "RESOLVED",
        academic_result: {
          cgpa: scoped.academic.cgpa,
          profile_verified: scoped.academic.profile_verified,
        },
        profile: {
          reg_no: regNo,
          email: account.email,
          personal: scoped.personal,
          academic: scoped.academic,
          qualifications: scoped.qualifications,
        },
      });
    }),

    // TPO: POST /api/tpo/reports/
    http.post(`${baseUrl}/api/tpo/reports/`, async ({ request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;

      const raw = (await request.json().catch(() => ({}))) as {
        filters?: Record<string, unknown>;
        group_by?: string | null;
        columns?: string[];
      };

      const db = getMockDb();
      const allStudents = db.adminStudents.map((s) => {
        const placed = db.jobPlacements.find((p) => p.reg_no === s.reg_no);
        return {
          reg_no: s.reg_no,
          name: s.full_name,
          degree_code: s.degree.code,
          specialization: s.specialization,
          graduation_year: s.graduation_year,
          cgpa: s.cgpa,
          active_backlogs: s.active_backlogs,
          profile_verified: s.profile_verified ? 1 : 0,
          is_placed: Boolean(placed),
          company_name: placed?.company_name ?? null,
          ctc: placed?.ctc ?? null,
        };
      });

      const filters = raw.filters ?? {};
      const filtered = allStudents.filter((row) => {
        if (typeof filters.min_cgpa === "number" && (row.cgpa ?? 0) < filters.min_cgpa) {
          return false;
        }
        if (typeof filters.max_cgpa === "number" && (row.cgpa ?? 10) > filters.max_cgpa) {
          return false;
        }
        if (
          typeof filters.placed === "boolean" &&
          row.is_placed !== filters.placed
        ) {
          return false;
        }
        return true;
      });

      const placedCount = filtered.filter((r) => r.is_placed).length;
      return HttpResponse.json({
        generated_at: new Date().toISOString(),
        filters,
        group_by: raw.group_by ?? null,
        summary: {
          total_students: filtered.length,
          placed_students: placedCount,
          unplaced_students: filtered.length - placedCount,
        },
        grouped_statistics: [],
        total_rows: filtered.length,
        rows: filtered,
      });
    }),

    // TPO: POST /api/tpo/announcements/
    http.post(`${baseUrl}/api/tpo/announcements/`, async ({ request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;

      const raw = (await request.json().catch(() => null)) as {
        title?: string;
        message?: string;
        recipients?: Record<string, unknown>;
      } | null;

      if (!raw?.title?.trim() || !raw?.message?.trim()) {
        return HttpResponse.json(
          { message: "Title and message are required" },
          { status: 400 },
        );
      }

      const db = getMockDb();
      const nextId = Math.max(0, ...db.announcements.map((a) => a.id)) + 1;
      const createdAt = new Date().toISOString();
      db.announcements.unshift({
        id: nextId,
        cycle_id: 1,
        title: raw.title.trim(),
        body_html_safe: `<p>${raw.message.trim()}</p>`,
        posted_at: createdAt,
        pinned: false,
        attachments: [],
      });

      return HttpResponse.json(
        {
          notification_id: nextId,
          type: "ANNOUNCEMENT",
          title: raw.title.trim(),
          message: raw.message.trim(),
          recipients: raw.recipients ?? { scope: "ALL" },
          created_at: createdAt,
        },
        { status: 201 },
      );
    }),

    // Student: GET /api/dash/student/
    http.get(`${baseUrl}/api/dash/student/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;

      const db = getMockDb();
      const scoped = getScopedStudentState(db, auth.account);
      const myApps = db.placementApplications.filter((a) => a.reg_no === auth.account.id);
      const myPlacements = db.jobPlacements.filter((p) => p.reg_no === auth.account.id);
      const highestCtc = myPlacements.reduce<number | null>(
        (max, p) => (p.ctc !== null && (max === null || p.ctc > max) ? p.ctc : max),
        null,
      );
      const publishedJobs = db.placementJobs.filter((j) => j.status === "PUBLISHED");
      const pendingCorrections = db.correctionRequests.filter(
        (c) => c.reg_no === auth.account.id && c.status === "PENDING",
      );

      return HttpResponse.json({
        student_overview: {
          reg_no: auth.account.id,
          name: scoped.personal.name,
          email: auth.account.email,
          degree_code: scoped.academic.degree_code,
          degree_name: scoped.academic.degree_name,
          specialization: scoped.academic.specialization,
          cgpa: scoped.academic.cgpa,
          active_backlogs: scoped.academic.active_backlogs,
          profile_verified: scoped.academic.profile_verified,
          is_placed: myPlacements.length > 0,
          placement_count: myPlacements.length,
          highest_ctc: highestCtc,
        },
        profile_completion: {
          percentage: 85,
          completed_count: 6,
          total_count: 7,
          items: [],
        },
        verification: {
          profile_verified: scoped.academic.profile_verified,
          verified_at: scoped.academic.verified_at,
          cgpa: scoped.academic.cgpa,
          pending_correction_requests: pendingCorrections.length,
          latest_correction_status: pendingCorrections[0]?.status ?? null,
        },
        academic_performance: {
          cgpa: scoped.academic.cgpa,
          semester_results: scoped.academic.semester_results,
          trend: "steady",
        },
        recommended_jobs: {
          count: publishedJobs.length,
          jobs: publishedJobs.slice(0, 4).map((j) => ({
            job_id: j.job_id,
            company_name: j.company_name,
            job_title: j.job_title,
            ctc: j.ctc,
            closes_at: j.closes_at,
            already_applied: myApps.some((a) => a.job_id === j.job_id),
          })),
        },
        upcoming_rounds: [],
        upcoming_deadlines: publishedJobs
          .filter((j) => j.closes_at)
          .slice(0, 3)
          .map((j) => ({
            job_id: j.job_id,
            company_name: j.company_name,
            job_title: j.job_title,
            closes_at: j.closes_at!,
          })),
        pending_actions: [],
        recent_activity: myApps.slice(0, 5).map((a) => ({
          type: "application",
          title: `Applied to job #${a.job_id} (${a.status})`,
          at: a.updated_at,
          job_id: a.job_id,
        })),
        placement_offers: {
          is_placed: myPlacements.length > 0,
          total_placements: myPlacements.length,
          highest_ctc: highestCtc,
          offers: myPlacements,
        },
      });
    }),

    // TPO: GET /api/dash/tpo/
    http.get(`${baseUrl}/api/dash/tpo/`, async ({ request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;

      const db = getMockDb();
      const url = new URL(request.url);
      const filters = Object.fromEntries(url.searchParams.entries());
      const activeDrives = db.placementJobs.filter((j) => j.status === "PUBLISHED").length;
      const placedUnique = new Set(db.jobPlacements.map((p) => p.reg_no)).size;
      const totalStudents = db.adminStudents.length;

      return HttpResponse.json({
        filters,
        kpis: {
          total_students: totalStudents,
          verified_profiles: db.adminStudents.filter((s) => s.profile_verified).length,
          placed_students: placedUnique,
          placement_rate: totalStudents > 0 ? Number(((placedUnique / totalStudents) * 100).toFixed(1)) : 0,
          active_drives: activeDrives,
          total_applications: db.placementApplications.length,
          highest_ctc: 2400000,
          average_ctc: 1450000,
          median_ctc: 1400000,
        },
        package_distribution: [
          { bucket: "5-10 LPA", count: 4 },
          { bucket: "10-15 LPA", count: 8 },
          { bucket: "15+ LPA", count: 5 },
        ],
        department_wise: [
          {
            degree_code: "BTECH",
            specialization: "Computer Science and Engineering",
            total_students: totalStudents,
            placed_students: placedUnique,
            placement_rate: totalStudents > 0 ? Number(((placedUnique / totalStudents) * 100).toFixed(1)) : 0,
            average_ctc: 1450000,
            highest_ctc: 2400000,
          },
        ],
        monthly_placements: [
          { month: "2026-12", count: db.jobPlacements.length },
        ],
        multi_offer_stats: {
          single_offer: placedUnique,
          two_offers: 0,
          three_or_more_offers: 0,
        },
      });
    }),

    // TPO: GET & POST /api/tpo/registration-batches/
    http.get(`${baseUrl}/api/tpo/registration-batches/`, async ({ request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;
      return HttpResponse.json({
        batches: [
          { batch_year: 2023, enabled: false },
          { batch_year: 2024, enabled: true },
        ],
      });
    }),

    http.post(`${baseUrl}/api/tpo/registration-batches/`, async ({ request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;
      const body = (await request.json().catch(() => ({}))) as {
        batch_year?: number;
        enabled?: boolean;
      };
      if (!body.batch_year || body.batch_year < 2023 || body.batch_year > 2099) {
        return HttpResponse.json({ batch_year: "Batch year must be 2023-2099" }, { status: 400 });
      }
      return HttpResponse.json({
        message: "Batch setting updated",
        batch_year: body.batch_year,
        enabled: Boolean(body.enabled),
      });
    }),

    // TPO: GET, POST, PATCH /api/tpo/semesters/
    http.get(`${baseUrl}/api/tpo/semesters/`, async ({ request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;
      return HttpResponse.json({
        max_semesters: 8,
        settings: [
          { batch_year: 2024, program_id: 1, semester: 1, credits: 20, enabled: true },
          { batch_year: 2024, program_id: 1, semester: 2, credits: 20, enabled: true },
          { batch_year: 2024, program_id: 1, semester: 3, credits: 25, enabled: true },
          { batch_year: 2024, program_id: 1, semester: 4, credits: 24, enabled: true },
          { batch_year: 2024, program_id: 1, semester: 5, credits: 24, enabled: true },
          { batch_year: 2024, program_id: 1, semester: 6, credits: 22, enabled: true },
        ],
      });
    }),

    http.post(`${baseUrl}/api/tpo/semesters/`, async ({ request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;
      return HttpResponse.json({
        message: "Semester setting saved",
        academics_updated: 1,
      });
    }),

    http.patch(`${baseUrl}/api/tpo/semesters/`, async ({ request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;
      return HttpResponse.json({ message: "Program semester limit updated" });
    }),

    // TPO: POST /api/tpo/jobs/:jobId/applicants/import/ & placements/import/
    http.post(`${baseUrl}/api/tpo/jobs/:jobId/applicants/import/`, async ({ request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;
      const fd = await request.formData().catch(() => null);
      const mode = String(fd?.get("mode") ?? "preview");
      if (mode === "confirm") {
        return HttpResponse.json({ mode: "confirm", updated_count: 1 });
      }
      return HttpResponse.json({
        mode: "preview",
        preview_token: "prev_tok_mock_123",
        counts: { total: 1 },
        rows: [{ row_number: 2, reg_no: "2400000001", status: "SELECTED" }],
        rejected_remaining: [],
      });
    }),

    http.post(`${baseUrl}/api/tpo/jobs/:jobId/placements/import/`, async ({ request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;
      const fd = await request.formData().catch(() => null);
      const mode = String(fd?.get("mode") ?? "preview");
      if (mode === "confirm") {
        return HttpResponse.json({ mode: "confirm", confirmed_count: 1 });
      }
      return HttpResponse.json({
        mode: "preview",
        preview_token: "prev_place_mock_123",
        counts: { total: 1 },
        rows: [{ row_number: 2, reg_no: "2400000001", ctc: 1400000 }],
      });
    }),

    // Admin: GET & POST /api/admin/feedback/
    http.post(`${baseUrl}/api/admin/feedback/`, async ({ request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) {
        return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      }
      const raw = (await request.json().catch(() => ({}))) as {
        type?: "ISSUE" | "FEEDBACK";
        title?: string;
        message?: string;
      };
      return HttpResponse.json(
        {
          feedback_id: Math.floor(10 + Math.random() * 900),
          type: raw.type ?? "ISSUE",
          created_at: new Date().toISOString(),
        },
        { status: 201 },
      );
    }),

    http.get(`${baseUrl}/api/admin/feedback/`, async ({ request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) {
        return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      }
      return HttpResponse.json({
        total: 1,
        feedback_count: 0,
        issue_count: 1,
        has_more: false,
        limit: 25,
        offset: 0,
        items: [
          {
            feedback_id: 1,
            type: "ISSUE",
            title: "Sample issue",
            message: "Sample diagnostic report",
            page_path: "/profile",
            sender_role: "student",
            sender_id: "2400000001",
            created_at: new Date().toISOString(),
          },
        ],
      });
    }),

    http.get(`${baseUrl}/api/admin/dashboard/`, async ({ request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) {
        return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      }
      return HttpResponse.json({
        generated_at: new Date().toISOString(),
        registrations: {
          total: 50,
          students: {
            total: 45,
            active: 44,
            inactive: 1,
            verified_active_with_cgpa: 38,
            new_last_7_days: 5,
          },
          staff: {
            total: 5,
            tpo: 3,
            hod: 1,
            admin: 1,
            pending_role_selection: 0,
          },
        },
        recruitment: {
          total_jobs: 4,
          jobs_by_status: { PUBLISHED: 3, DRAFT: 1 },
          open_jobs: 3,
          total_applications: 12,
          selections_awaiting_confirmation: 1,
          pending_profile_corrections: 1,
          placed_students: 2,
          confirmed_offers: 2,
          placement_rate: 4.5,
        },
        feedback_summary: {
          total: 1,
          feedback: 0,
          issues: 1,
        },
      });
    }),
  ];
}
