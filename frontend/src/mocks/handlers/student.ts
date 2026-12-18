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
      const now = Date.now();
      const activeDrives = db.placementJobs.filter(
        (j) =>
          j.status === "PUBLISHED" &&
          j.opens_at &&
          j.closes_at &&
          new Date(j.opens_at).getTime() <= now &&
          now < new Date(j.closes_at).getTime(),
      ).length;
      const unreadNotifications = scoped.notifications.filter((n) => !n.read).length;

      return HttpResponse.json({
        active_drives: activeDrives,
        applications: scoped.applications.length,
        unread_notifications: unreadNotifications,
        profile_status:
          scoped.academic.profile_verified === 1
            ? "verified"
            : scoped.flag.is_flagged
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

    http.get(`${baseUrl}/cycles/`, async ({ request }) => {
      await mockDelay();
      if (!findAccountFromAuthHeader(request)) {
        return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      }
      return HttpResponse.json(getMockDb().cycles);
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
