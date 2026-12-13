import { delay, HttpResponse, http } from "msw";
import { PAGE_SIZE } from "@/lib/config/constants";
import { getMockDb } from "@/mocks/data/seed";
import { findAccountFromAuthHeader } from "./accounts";
import { getScopedStudentState } from "./scope";

async function mockDelay() {
  if (process.env.NODE_ENV === "test") return;
  await delay(180);
}

function checkMockError(url: URL) {
  const errCode = url.searchParams.get("mock_error");
  if (!errCode) return null;
  const status = Number.parseInt(errCode, 10) || 500;
  return HttpResponse.json({ message: `Simulated ${status} error` }, { status });
}

function paginate<T>(items: T[], url: URL) {
  const page = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
  const pageSize = Math.max(
    1,
    Number.parseInt(url.searchParams.get("page_size") ?? String(PAGE_SIZE), 10) || PAGE_SIZE,
  );
  const start = (page - 1) * pageSize;
  const results = items.slice(start, start + pageSize);
  return {
    count: items.length,
    next: start + pageSize < items.length ? `?page=${page + 1}` : null,
    previous: page > 1 ? `?page=${page - 1}` : null,
    results,
  };
}

export function createStudentHandlers(baseUrl: string) {
  return [
    http.get(`${baseUrl}/students/me/`, async ({ request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      const err = checkMockError(new URL(request.url));
      if (err) return err;
      const scoped = getScopedStudentState(getMockDb(), account);
      return HttpResponse.json(scoped.profile);
    }),

    http.patch(`${baseUrl}/students/me/`, async ({ request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const scoped = getScopedStudentState(getMockDb(), account);

      const editableKeys = [
        "gender",
        "personal_email",
        "phone",
        "whatsapp_number",
        "date_of_birth",
        "linkedin_url",
        "github_url",
        "portfolio_url",
        "full_name",
      ] as const;

      for (const key of editableKeys) {
        if (typeof body[key] === "string") {
          (scoped.profile as Record<string, unknown>)[key] = body[key];
          if (key === "full_name") {
            account.full_name = body[key] as string;
          }
        }
      }
      if (typeof body.onboarding_step === "number") {
        account.onboarding_step = body.onboarding_step;
      }
      if (typeof body.onboarding_complete === "boolean") {
        account.onboarding_complete = body.onboarding_complete;
      }

      return HttpResponse.json(scoped.profile);
    }),

    http.get(`${baseUrl}/students/me/academics/`, async ({ request }) => {
      await mockDelay();
      if (!findAccountFromAuthHeader(request)) {
        return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      }
      return HttpResponse.json(getMockDb().academics);
    }),

    http.get(`${baseUrl}/students/me/completeness/`, async ({ request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) {
        return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      }
      const scoped = getScopedStudentState(getMockDb(), account);
      const items = [
        {
          key: "personal_details",
          label: "Personal details",
          done: Boolean(scoped.profile.phone && scoped.profile.personal_email),
          href: "/profile#personal",
        },
        {
          key: "links",
          label: "Add LinkedIn or GitHub",
          done: Boolean(scoped.profile.linkedin_url || scoped.profile.github_url),
          href: "/profile#links",
        },
        {
          key: "portfolio",
          label: "Add portfolio link",
          done: Boolean(scoped.profile.portfolio_url),
          href: "/profile#links",
        },
        {
          key: "resume",
          label: "Upload a primary resume",
          done: scoped.resumes.some((r) => r.is_primary),
          href: "/profile#resumes",
        },
      ];
      const doneCount = items.filter((i) => i.done).length;
      const percent = Math.round((doneCount / items.length) * 100);
      return HttpResponse.json({ percent, items });
    }),

    http.get(`${baseUrl}/students/me/dashboard/`, async ({ request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) {
        return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      }
      const err = checkMockError(new URL(request.url));
      if (err) return err;

      const db = getMockDb();
      const scoped = getScopedStudentState(db, account);
      const activeDrives = db.jobs.filter((j) => j.status === "open").length;
      const unreadNotifications = scoped.notifications.filter((n) => !n.read).length;

      return HttpResponse.json({
        active_drives: activeDrives,
        applications: scoped.applications.length,
        unread_notifications: unreadNotifications,
        profile_status: scoped.profile.profile_verified
          ? "verified"
          : scoped.profile.flag.is_flagged
            ? "flagged"
            : "pending",
        upcoming: db.calendarEvents.map((e) => ({
          type: e.type === "event" ? "deadline" : e.type,
          job_id: e.job_id ?? 1,
          title: e.title,
          at: e.starts_at,
        })),
        recent_activity: scoped.applications.slice(0, 3).map((app) => ({
          id: app.id,
          text: `${app.status === "shortlisted" ? "Shortlisted at" : "Applied to"} ${app.job.company.name}`,
          at: app.applied_at,
        })),
      });
    }),

    http.get(`${baseUrl}/students/me/resumes/`, async ({ request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      const scoped = getScopedStudentState(getMockDb(), account);
      return HttpResponse.json(scoped.resumes);
    }),

    http.post(`${baseUrl}/students/me/resumes/`, async ({ request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      const scoped = getScopedStudentState(getMockDb(), account);
      const nextId = Math.max(0, ...scoped.resumes.map((r) => r.id)) + 1;
      const formData = await request.formData().catch(() => null);
      const uploaded = formData?.get("file");
      const name = uploaded instanceof File ? uploaded.name : `Resume_${nextId}.pdf`;
      const sizeBytes = uploaded instanceof File ? uploaded.size : 145_000;
      const created = {
        id: nextId,
        name,
        created_at: new Date().toISOString(),
        is_primary: scoped.resumes.length === 0,
        warnings: [],
        size_bytes: sizeBytes,
      };
      scoped.resumes.unshift(created);
      return HttpResponse.json(created, { status: 201 });
    }),

    http.patch(`${baseUrl}/students/me/resumes/:id/`, async ({ params, request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      const id = Number(params.id);
      const scoped = getScopedStudentState(getMockDb(), account);
      const target = scoped.resumes.find((r) => r.id === id);
      if (!target) return HttpResponse.json({ message: "Not found" }, { status: 404 });
      for (const r of scoped.resumes) {
        r.is_primary = r.id === id;
      }
      return HttpResponse.json(target);
    }),

    http.delete(`${baseUrl}/students/me/resumes/:id/`, async ({ params, request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      const id = Number(params.id);
      const scoped = getScopedStudentState(getMockDb(), account);
      scoped.resumes = scoped.resumes.filter((r) => r.id !== id);
      return new HttpResponse(null, { status: 204 });
    }),

    http.get(`${baseUrl}/students/me/resumes/:id/download/`, async ({ params, request }) => {
      await mockDelay();
      if (!findAccountFromAuthHeader(request)) {
        return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      }
      return HttpResponse.json({
        url: `https://example.invalid/signed-resume-${params.id}.pdf`,
        expires_in: 300,
      });
    }),

    http.get(`${baseUrl}/cycles/`, async ({ request }) => {
      await mockDelay();
      if (!findAccountFromAuthHeader(request)) {
        return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      }
      return HttpResponse.json(getMockDb().cycles);
    }),

    http.get(`${baseUrl}/jobs/`, async ({ request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      const url = new URL(request.url);
      const err = checkMockError(url);
      if (err) return err;

      const scoped = getScopedStudentState(getMockDb(), account);
      const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
      const status = url.searchParams.get("status");
      const eligibleOnly = url.searchParams.get("eligible") === "true";
      const jobType = url.searchParams.get("job_type");
      const company = (url.searchParams.get("company") ?? "").trim().toLowerCase();
      const ordering = url.searchParams.get("ordering") ?? "deadline";

      let items = [...getMockDb().jobs];
      if (q) {
        items = items.filter(
          (j) =>
            j.title.toLowerCase().includes(q) ||
            j.company.name.toLowerCase().includes(q) ||
            j.location.toLowerCase().includes(q),
        );
      }
      if (status) {
        items = items.filter((j) => j.status === status);
      }
      if (eligibleOnly) {
        items = items.filter((j) => j.eligibility.eligible);
      }
      if (jobType) {
        items = items.filter((j) => j.job_type === jobType);
      }
      if (company) {
        items = items.filter((j) => j.company.name.toLowerCase().includes(company));
      }
      if (ordering === "deadline") {
        items.sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime());
      } else if (ordering === "-created") {
        items.sort((a, b) => b.id - a.id);
      }

      const summaryList = items.map((j) => ({
        id: j.id,
        company: j.company,
        title: j.title,
        job_type: j.job_type,
        location: j.location,
        ctc_lpa: j.ctc_lpa,
        stipend_monthly: j.stipend_monthly,
        deadline: j.deadline,
        status: j.status,
        eligibility: j.eligibility,
        applied: scoped.appliedJobIds.has(j.id),
      }));
      return HttpResponse.json(paginate(summaryList, url));
    }),

    http.get(`${baseUrl}/jobs/:id/`, async ({ params, request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      const id = Number(params.id);
      const db = getMockDb();
      const scoped = getScopedStudentState(db, account);
      const job = db.jobs.find((j) => j.id === id);
      if (!job) return HttpResponse.json({ message: "Job not found" }, { status: 404 });
      const myApplication = scoped.applications.find((a) => a.job.id === id) ?? null;
      return HttpResponse.json({
        ...job,
        applied: scoped.appliedJobIds.has(job.id),
        my_application: myApplication,
      });
    }),

    http.post(`${baseUrl}/jobs/:id/apply/`, async ({ params, request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      const id = Number(params.id);
      const db = getMockDb();
      const scoped = getScopedStudentState(db, account);
      const job = db.jobs.find((j) => j.id === id);
      if (!job) return HttpResponse.json({ message: "Job not found" }, { status: 404 });
      if (!job.eligibility.eligible || job.status !== "open") {
        return HttpResponse.json(
          { message: "You are not eligible or the drive is closed." },
          { status: 403 },
        );
      }

      const idempotencyKey = request.headers.get("idempotency-key");
      if (idempotencyKey) {
        const cacheKey = `${account.email}:${id}:${idempotencyKey}`;
        const cached = db.idempotencyCache.get(cacheKey);
        if (cached) {
          return HttpResponse.json(cached, { status: 201 });
        }
      }

      if (scoped.appliedJobIds.has(job.id)) {
        return HttpResponse.json({ message: "Already applied to this drive." }, { status: 409 });
      }

      const created = {
        id: Math.max(0, ...scoped.applications.map((a) => a.id)) + 1,
        job: { id: job.id, title: job.title, company: job.company },
        status: "applied" as const,
        current_stage: job.rounds[0]?.name ?? "Application Submitted",
        stages: [
          {
            name: "Application Submitted",
            status: "passed" as const,
            scheduled_at: new Date().toISOString(),
          },
          ...job.rounds.map((r) => ({
            name: r.name,
            status: "pending" as const,
            scheduled_at: r.scheduled_at,
          })),
        ],
        applied_at: new Date().toISOString(),
      };

      scoped.appliedJobIds.add(job.id);
      scoped.applications.unshift(created);
      if (idempotencyKey) {
        db.idempotencyCache.set(`${account.email}:${id}:${idempotencyKey}`, created);
      }
      return HttpResponse.json(created, { status: 201 });
    }),

    http.get(`${baseUrl}/applications/`, async ({ request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      const scoped = getScopedStudentState(getMockDb(), account);
      return HttpResponse.json(paginate(scoped.applications, new URL(request.url)));
    }),

    http.post(`${baseUrl}/applications/:id/withdraw/`, async ({ params, request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      const id = Number(params.id);
      const scoped = getScopedStudentState(getMockDb(), account);
      const app = scoped.applications.find((a) => a.id === id);
      if (!app) return HttpResponse.json({ message: "Not found" }, { status: 404 });
      app.status = "withdrawn";
      app.current_stage = null;
      return HttpResponse.json(app);
    }),

    http.get(`${baseUrl}/offers/`, async ({ request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      return HttpResponse.json(getScopedStudentState(getMockDb(), account).offers);
    }),

    http.post(`${baseUrl}/offers/:id/accept/`, async ({ params, request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      const scoped = getScopedStudentState(getMockDb(), account);
      const offer = scoped.offers.find((o) => o.id === Number(params.id));
      if (!offer) return HttpResponse.json({ message: "Not found" }, { status: 404 });
      offer.status = "accepted";
      return HttpResponse.json(offer);
    }),

    http.post(`${baseUrl}/offers/:id/decline/`, async ({ params, request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      const scoped = getScopedStudentState(getMockDb(), account);
      const offer = scoped.offers.find((o) => o.id === Number(params.id));
      if (!offer) return HttpResponse.json({ message: "Not found" }, { status: 404 });
      offer.status = "declined";
      return HttpResponse.json(offer);
    }),

    http.get(`${baseUrl}/announcements/`, async ({ request }) => {
      await mockDelay();
      if (!findAccountFromAuthHeader(request)) {
        return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      }
      const url = new URL(request.url);
      return HttpResponse.json(paginate(getMockDb().announcements, url));
    }),

    http.get(`${baseUrl}/notifications/`, async ({ request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      const url = new URL(request.url);
      const status = url.searchParams.get("status");
      let items = [...getScopedStudentState(getMockDb(), account).notifications];
      if (status === "new") items = items.filter((n) => !n.read);
      if (status === "history") items = items.filter((n) => n.read);
      return HttpResponse.json(paginate(items, url));
    }),

    http.get(`${baseUrl}/notifications/unread-count/`, async ({ request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      const count = getScopedStudentState(getMockDb(), account).notifications.filter(
        (n) => !n.read,
      ).length;
      return HttpResponse.json({ count });
    }),

    http.post(`${baseUrl}/notifications/:id/read/`, async ({ params, request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      const item = getScopedStudentState(getMockDb(), account).notifications.find(
        (n) => n.id === Number(params.id),
      );
      if (item) item.read = true;
      return HttpResponse.json({ ok: true });
    }),

    http.post(`${baseUrl}/notifications/read-all/`, async ({ request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      for (const n of getScopedStudentState(getMockDb(), account).notifications) {
        n.read = true;
      }
      return HttpResponse.json({ ok: true });
    }),

    http.get(`${baseUrl}/calendar/events/`, async ({ request }) => {
      await mockDelay();
      if (!findAccountFromAuthHeader(request)) {
        return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      }
      const url = new URL(request.url);
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");
      let events = [...getMockDb().calendarEvents];
      if (from) {
        const fromMs = new Date(`${from}T00:00:00Z`).getTime();
        events = events.filter((e) => new Date(e.starts_at).getTime() >= fromMs);
      }
      if (to) {
        const toMs = new Date(`${to}T23:59:59Z`).getTime();
        events = events.filter((e) => new Date(e.starts_at).getTime() <= toMs);
      }
      events.sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());
      return HttpResponse.json(events);
    }),

    http.post(`${baseUrl}/support/requests/`, async ({ request }) => {
      await mockDelay();
      if (!findAccountFromAuthHeader(request)) {
        return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      }
      const body = (await request.json().catch(() => ({}))) as {
        category?: string;
        subject?: string;
        message?: string;
      };
      const db = getMockDb();
      const created = {
        id: db.supportRequests.length + 1,
        category: body.category ?? "other",
        subject: body.subject ?? "",
        message: body.message ?? "",
        created_at: new Date().toISOString(),
      };
      db.supportRequests.unshift(created);
      return HttpResponse.json(created, { status: 201 });
    }),
  ];
}
