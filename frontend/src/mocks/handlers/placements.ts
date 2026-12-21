import { delay, HttpResponse, http } from "msw";
import { getMockDb, type MockPlacementJob } from "@/mocks/data/seed";
import { findAccountFromAuthHeader } from "./accounts";
import { getScopedStudentState } from "./scope";

async function mockDelay() {
  if (process.env.NODE_ENV === "test") return;
  await delay(140);
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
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

function requireTpo(request: Request) {
  const account = findAccountFromAuthHeader(request);
  if (!account) {
    return { error: HttpResponse.json({ message: "Unauthorized" }, { status: 401 }) };
  }
  if (account.role !== "tpo") {
    return { error: HttpResponse.json({ detail: "TPO access only" }, { status: 403 }) };
  }
  return { account };
}

function isApplicationOpen(job: MockPlacementJob): boolean {
  if (job.status !== "PUBLISHED" || !job.opens_at || !job.closes_at) return false;
  const now = Date.now();
  const opens = new Date(job.opens_at).getTime();
  const closes = new Date(job.closes_at).getTime();
  return Number.isFinite(opens) && Number.isFinite(closes) && opens <= now && now < closes;
}

const BIODATA_FIELD_TYPE_MAP: Record<string, string> = {
  reg_no: "text",
  name: "text",
  email: "email",
  personal_email: "email",
  phone_no: "tel",
  whatsapp_no: "tel",
  date_of_birth: "date",
  gender: "text",
  program_id: "number",
  degree_id: "number",
  degree_name: "text",
  degree_code: "text",
  specialization: "text",
  mode: "text",
  admission_year: "number",
  graduation_year: "number",
  cgpa: "number",
  active_backlogs: "number",
  total_backlogs: "number",
  lateral_entry: "boolean",
  education_gap_years: "number",
  profile_verified: "number",
};

function checkEligibility(
  job: MockPlacementJob,
  personal: ReturnType<typeof getScopedStudentState>["personal"],
  academic: ReturnType<typeof getScopedStudentState>["academic"],
): string[] {
  const reasons: string[] = [];
  const criteria = job.eligibility_criteria;

  if (criteria.min_cgpa !== undefined && criteria.min_cgpa !== null) {
    if (academic.cgpa === null || academic.cgpa < criteria.min_cgpa) {
      reasons.push(
        `Minimum CGPA required: ${criteria.min_cgpa}. Your CGPA: ${academic.cgpa ?? "Not calculated"}`,
      );
    }
  }
  if (criteria.max_active_backlogs !== undefined && criteria.max_active_backlogs !== null) {
    if (academic.active_backlogs > criteria.max_active_backlogs) {
      reasons.push(
        `Maximum active backlogs allowed: ${criteria.max_active_backlogs}. Your active backlogs: ${academic.active_backlogs}`,
      );
    }
  }
  if (
    criteria.graduation_batches &&
    criteria.graduation_batches.length > 0 &&
    (academic.graduation_year === null ||
      !criteria.graduation_batches.includes(academic.graduation_year))
  ) {
    reasons.push(`Eligible graduation batches: ${criteria.graduation_batches.join(", ")}`);
  }
  if (
    criteria.eligible_programs &&
    criteria.eligible_programs.length > 0 &&
    (academic.program_id === null || !criteria.eligible_programs.includes(academic.program_id))
  ) {
    reasons.push("Your program is not eligible for this drive.");
  }
  if (
    criteria.eligible_degrees &&
    criteria.eligible_degrees.length > 0 &&
    (academic.degree_id === null || !criteria.eligible_degrees.includes(academic.degree_id))
  ) {
    reasons.push("Your degree is not eligible for this drive.");
  }
  if (criteria.allow_lateral_entry === false && academic.lateral_entry) {
    reasons.push("Lateral-entry students are not eligible for this drive.");
  }
  if (!personal.reg_no) {
    reasons.push("Missing registration number.");
  }

  return reasons;
}

function readBiodataValue(
  key: string,
  personal: ReturnType<typeof getScopedStudentState>["personal"],
  academic: ReturnType<typeof getScopedStudentState>["academic"],
): string | number | boolean | null {
  if (key in personal) {
    return (personal as unknown as Record<string, string | number | boolean | null>)[key] ?? null;
  }
  if (key in academic) {
    return (academic as unknown as Record<string, string | number | boolean | null>)[key] ?? null;
  }
  return null;
}

const ALLOWED_JOB_TRANSITIONS: Record<MockPlacementJob["status"], Set<MockPlacementJob["status"]>> =
  {
    DRAFT: new Set(["DRAFT", "PUBLISHED"]),
    PUBLISHED: new Set(["PUBLISHED", "CLOSED"]),
    CLOSED: new Set(["CLOSED", "PUBLISHED", "COMPLETED"]),
    COMPLETED: new Set(["COMPLETED"]),
  };

export function createPlacementHandlers(baseUrl: string) {
  return [
    // Student: GET /placements/jobs/
    http.get(`${baseUrl}/api/placement/jobs/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;

      const jobs = getMockDb()
        .placementJobs.filter((j) => j.status !== "DRAFT")
        .map((j) => ({
          ...j,
          is_application_open: isApplicationOpen(j),
        }));

      return HttpResponse.json({
        total_jobs: jobs.length,
        jobs,
      });
    }),

    // Student: GET /placements/jobs/:id/apply/
    http.get(`${baseUrl}/api/placement/jobs/:id/apply/`, async ({ params, request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;

      const db = getMockDb();
      const jobId = Number(params.id);
      const job = db.placementJobs.find((j) => j.job_id === jobId && j.status !== "DRAFT");
      if (!job) {
        return HttpResponse.json({ detail: "Job not found" }, { status: 404 });
      }

      const scoped = getScopedStudentState(db, auth.account);
      const reasons = checkEligibility(job, scoped.personal, scoped.academic);
      if (reasons.length > 0) {
        return HttpResponse.json(
          {
            message: "You are not eligible for this job",
            reasons,
          },
          { status: 403 },
        );
      }

      const existingApp = db.placementApplications.find(
        (a) => a.job_id === jobId && a.reg_no === scoped.personal.reg_no,
      );
      const open = isApplicationOpen(job);
      const alreadyApplied = Boolean(existingApp);

      const resolvedFields = job.application_fields.map((field) => {
        if (existingApp) {
          return {
            ...field,
            type:
              field.type ??
              (field.field ? BIODATA_FIELD_TYPE_MAP[field.field] ?? "text" : "text"),
            value: existingApp.answers[field.id] ?? null,
            readonly: true,
          };
        }
        if (field.source === "biodata" && field.field) {
          const val = readBiodataValue(field.field, scoped.personal, scoped.academic);
          const hasValue = val !== null && val !== undefined && val !== "";
          return {
            ...field,
            type: field.type ?? BIODATA_FIELD_TYPE_MAP[field.field] ?? "text",
            value: val,
            readonly: hasValue,
          };
        }
        return {
          ...field,
          type: field.type ?? "text",
          value: null,
          readonly: false,
        };
      });

      return HttpResponse.json({
        job_id: job.job_id,
        company_name: job.company_name,
        job_title: job.job_title,
        is_eligible: true,
        is_application_open: open,
        already_applied: alreadyApplied,
        application_status: existingApp?.status ?? null,
        can_apply: open && !alreadyApplied,
        application_fields: resolvedFields,
      });
    }),

    // Student: POST /placements/jobs/:id/apply/
    http.post(`${baseUrl}/api/placement/jobs/:id/apply/`, async ({ params, request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;

      const db = getMockDb();
      const jobId = Number(params.id);
      const job = db.placementJobs.find((j) => j.job_id === jobId && j.status !== "DRAFT");
      if (!job) {
        return HttpResponse.json({ detail: "Job not found" }, { status: 404 });
      }

      const scoped = getScopedStudentState(db, auth.account);
      const reasons = checkEligibility(job, scoped.personal, scoped.academic);
      if (reasons.length > 0) {
        return HttpResponse.json(
          {
            message: "You are not eligible for this job",
            reasons,
          },
          { status: 403 },
        );
      }

      if (!isApplicationOpen(job)) {
        return HttpResponse.json({ message: "Applications are closed" }, { status: 400 });
      }

      const duplicate = db.placementApplications.find(
        (a) => a.job_id === jobId && a.reg_no === scoped.personal.reg_no,
      );
      if (duplicate) {
        return HttpResponse.json(
          { message: "You have already applied for this job" },
          { status: 400 },
        );
      }

      const raw = await request.json().catch(() => null);
      if (!isPlainObject(raw) || !isPlainObject(raw.answers)) {
        return HttpResponse.json({ answers: "Answers must be a JSON object" }, { status: 400 });
      }

      const submittedAnswers = raw.answers;
      const mergedAnswers: Record<string, unknown> = {};

      for (const field of job.application_fields) {
        let resolvedValue: unknown = null;
        if (field.source === "biodata" && field.field) {
          const dbVal = readBiodataValue(field.field, scoped.personal, scoped.academic);
          if (dbVal !== null && dbVal !== undefined && dbVal !== "") {
            // Authoritative biodata takes precedence silently over submitted input
            resolvedValue = dbVal;
          } else {
            resolvedValue = submittedAnswers[field.id] ?? null;
          }
        } else {
          resolvedValue = submittedAnswers[field.id] ?? null;
        }

        if (
          field.required &&
          (resolvedValue === null ||
            resolvedValue === undefined ||
            resolvedValue === "" ||
            (Array.isArray(resolvedValue) && resolvedValue.length === 0))
        ) {
          return HttpResponse.json(
            { message: `${field.label} is required` },
            { status: 400 },
          );
        }

        if (
          (field.type === "select" || field.type === "radio") &&
          resolvedValue !== null &&
          resolvedValue !== undefined &&
          resolvedValue !== "" &&
          field.options &&
          !field.options.includes(String(resolvedValue))
        ) {
          return HttpResponse.json(
            { message: `Invalid option for ${field.label}` },
            { status: 400 },
          );
        }

        mergedAnswers[field.id] = resolvedValue;
      }

      const nowIso = new Date().toISOString();
      const nextId = Math.max(100, ...db.placementApplications.map((a) => a.application_id)) + 1;
      const created = {
        application_id: nextId,
        job_id: jobId,
        reg_no: scoped.personal.reg_no,
        student_name: scoped.personal.name ?? scoped.personal.reg_no,
        answers: mergedAnswers,
        status: "APPLIED" as const,
        current_round: null,
        status_history: [
          {
            status: "APPLIED",
            round_id: null,
            timestamp: nowIso,
            performed_by: scoped.personal.reg_no,
          },
        ],
        completed_updates: [],
        edit_allowed: false,
        applied_at: nowIso,
        updated_at: nowIso,
        withdrawn_at: null,
      };
      db.placementApplications.push(created);

      return HttpResponse.json(
        {
          message: "Application submitted successfully",
          application_id: created.application_id,
          job_id: jobId,
          status: "APPLIED",
          applied_at: nowIso,
        },
        { status: 201 },
      );
    }),

    // TPO: GET /tpo/jobs/
    http.get(`${baseUrl}/api/tpo/jobs/`, async ({ request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;

      const db = getMockDb();
      const summary = [...db.placementJobs]
        .sort((a, b) => b.job_id - a.job_id)
        .map((j) => ({
          job_id: j.job_id,
          job_title: j.job_title,
          company_name: j.company_name,
          created_by: j.created_by,
          status: j.status,
          created_at: j.created_at,
          total_applications: db.placementApplications.filter((a) => a.job_id === j.job_id).length,
        }));

      return HttpResponse.json({
        total_jobs: summary.length,
        jobs: summary,
      });
    }),

    // TPO: POST /tpo/jobs/create/
    http.post(`${baseUrl}/api/tpo/jobs/create/`, async ({ request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;

      const raw = await request.json().catch(() => null);
      if (!isPlainObject(raw)) {
        return HttpResponse.json(["Expected a JSON object"], { status: 400 });
      }

      const companyName = typeof raw.company_name === "string" ? raw.company_name.trim() : "";
      const jobTitle = typeof raw.job_title === "string" ? raw.job_title.trim() : "";
      if (!companyName) {
        return HttpResponse.json({ company_name: "Company name is required" }, { status: 400 });
      }
      if (!jobTitle) {
        return HttpResponse.json({ job_title: "Job title is required" }, { status: 400 });
      }

      const status = (raw.status as MockPlacementJob["status"] | undefined) ?? "DRAFT";
      if (status !== "DRAFT" && status !== "PUBLISHED") {
        return HttpResponse.json({ status: "Initial status must be DRAFT or PUBLISHED" }, { status: 400 });
      }

      const opensAt = typeof raw.opens_at === "string" ? raw.opens_at : null;
      const closesAt = typeof raw.closes_at === "string" ? raw.closes_at : null;
      if (status === "PUBLISHED") {
        if (!opensAt || !closesAt) {
          return HttpResponse.json(
            { message: "opens_at and closes_at are required to publish a job" },
            { status: 400 },
          );
        }
        if (new Date(closesAt).getTime() <= new Date(opensAt).getTime() || new Date(closesAt).getTime() <= Date.now()) {
          return HttpResponse.json(
            { closes_at: "Closing date must be in the future and after opening date" },
            { status: 400 },
          );
        }
      }

      const db = getMockDb();
      const nextId = Math.max(0, ...db.placementJobs.map((j) => j.job_id)) + 1;
      const nowIso = new Date().toISOString();
      const created: MockPlacementJob = {
        job_id: nextId,
        company_name: companyName,
        job_title: jobTitle,
        job_description: typeof raw.job_description === "string" ? raw.job_description : null,
        ctc: typeof raw.ctc === "number" ? raw.ctc : null,
        job_details: isPlainObject(raw.job_details) ? raw.job_details : {},
        eligibility_criteria: isPlainObject(raw.eligibility_criteria)
          ? (raw.eligibility_criteria as MockPlacementJob["eligibility_criteria"])
          : {},
        application_fields: Array.isArray(raw.application_fields)
          ? (raw.application_fields as MockPlacementJob["application_fields"])
          : [],
        recruitment_timeline: Array.isArray(raw.recruitment_timeline)
          ? (raw.recruitment_timeline as MockPlacementJob["recruitment_timeline"])
          : [],
        updates: [],
        opens_at: opensAt,
        closes_at: closesAt,
        status,
        created_by: auth.account.full_name || "Placement Administrator",
        created_at: nowIso,
        updated_at: nowIso,
      };
      db.placementJobs.push(created);

      return HttpResponse.json(
        {
          message: "Job posting created successfully",
          job_id: nextId,
          status,
        },
        { status: 201 },
      );
    }),

    // TPO: GET /tpo/jobs/:id/manage/
    http.get(`${baseUrl}/api/tpo/jobs/:id/manage/`, async ({ params, request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;

      const db = getMockDb();
      const jobId = Number(params.id);
      const job = db.placementJobs.find((j) => j.job_id === jobId);
      if (!job) {
        return HttpResponse.json({ detail: "Job not found" }, { status: 404 });
      }
      const totalApplications = db.placementApplications.filter((a) => a.job_id === jobId).length;
      const editWindowOpen =
        Boolean(job.edit_allowed) &&
        (!job.edit_closes_at || new Date(job.edit_closes_at).getTime() > Date.now());

      return HttpResponse.json({
        ...job,
        edit_allowed: Boolean(job.edit_allowed),
        edit_closes_at: job.edit_closes_at ?? null,
        edit_window_open: editWindowOpen,
        is_application_open: isApplicationOpen(job),
        total_applications: totalApplications,
      });
    }),

    // TPO: PATCH /tpo/jobs/:id/manage/
    http.patch(`${baseUrl}/api/tpo/jobs/:id/manage/`, async ({ params, request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;

      const db = getMockDb();
      const jobId = Number(params.id);
      const job = db.placementJobs.find((j) => j.job_id === jobId);
      if (!job) {
        return HttpResponse.json({ detail: "Job not found" }, { status: 404 });
      }

      const raw = await request.json().catch(() => null);
      if (!isPlainObject(raw) || Object.keys(raw).length === 0) {
        return HttpResponse.json({ message: "Request body cannot be empty" }, { status: 400 });
      }

      if (typeof raw.status === "string") {
        const nextStatus = raw.status as MockPlacementJob["status"];
        if (!ALLOWED_JOB_TRANSITIONS[job.status].has(nextStatus)) {
          return HttpResponse.json(
            { status: `Transition ${job.status} -> ${nextStatus} is not allowed` },
            { status: 400 },
          );
        }
        if (nextStatus === "PUBLISHED") {
          const nextOpens = typeof raw.opens_at === "string" ? raw.opens_at : job.opens_at;
          const nextCloses = typeof raw.closes_at === "string" ? raw.closes_at : job.closes_at;
          if (!nextOpens || !nextCloses || new Date(nextCloses).getTime() <= Date.now()) {
            return HttpResponse.json(
              { closes_at: "Valid future closes_at and opens_at are required to publish" },
              { status: 400 },
            );
          }
          job.opens_at = nextOpens;
          job.closes_at = nextCloses;
        }
        if (nextStatus === "COMPLETED") {
          const hasSelected = db.placementApplications.some(
            (a) => a.job_id === jobId && a.status === "SELECTED",
          );
          if (hasSelected) {
            return HttpResponse.json(
              {
                status:
                  "Cannot complete job while SELECTED applicants have not been marked PLACED or OFFER_DECLINED",
              },
              { status: 400 },
            );
          }
        }
        job.status = nextStatus;
      }

      if ("application_fields" in raw && job.status !== "DRAFT") {
        return HttpResponse.json(
          { application_fields: "Application fields are locked after publication" },
          { status: 400 },
        );
      }

      if (typeof raw.job_title === "string") job.job_title = raw.job_title;
      if (typeof raw.company_name === "string") job.company_name = raw.company_name;
      if ("job_description" in raw) {
        job.job_description = typeof raw.job_description === "string" ? raw.job_description : null;
      }
      if ("ctc" in raw && (typeof raw.ctc === "number" || raw.ctc === null)) job.ctc = raw.ctc;
      if (isPlainObject(raw.job_details)) job.job_details = raw.job_details;
      if (isPlainObject(raw.eligibility_criteria)) {
        job.eligibility_criteria = raw.eligibility_criteria as MockPlacementJob["eligibility_criteria"];
      }
      if (Array.isArray(raw.recruitment_timeline)) {
        job.recruitment_timeline = raw.recruitment_timeline as MockPlacementJob["recruitment_timeline"];
      }
      if (Array.isArray(raw.application_fields)) {
        job.application_fields = raw.application_fields as MockPlacementJob["application_fields"];
      }
      if (typeof raw.opens_at === "string" || raw.opens_at === null) {
        job.opens_at = raw.opens_at as string | null;
      }
      if (typeof raw.closes_at === "string" || raw.closes_at === null) {
        job.closes_at = raw.closes_at as string | null;
      }
      if (typeof raw.edit_allowed === "boolean") {
        job.edit_allowed = raw.edit_allowed;
      }
      if ("edit_closes_at" in raw) {
        job.edit_closes_at = typeof raw.edit_closes_at === "string" ? raw.edit_closes_at : null;
      }
      job.updated_at = new Date().toISOString();

      return HttpResponse.json({
        message: "Job updated successfully",
        job_id: job.job_id,
        status: job.status,
        updated_at: job.updated_at,
      });
    }),

    // TPO: DELETE /tpo/jobs/:id/manage/
    http.delete(`${baseUrl}/api/tpo/jobs/:id/manage/`, async ({ params, request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;

      const db = getMockDb();
      const jobId = Number(params.id);
      const idx = db.placementJobs.findIndex((j) => j.job_id === jobId);
      if (idx === -1) {
        return HttpResponse.json({ detail: "Job not found" }, { status: 404 });
      }
      const job = db.placementJobs[idx];
      if (!job || job.status !== "DRAFT") {
        return HttpResponse.json(
          { message: "Only DRAFT jobs can be deleted" },
          { status: 400 },
        );
      }
      const hasApps = db.placementApplications.some((a) => a.job_id === jobId);
      if (hasApps) {
        return HttpResponse.json(
          { message: "Cannot delete a job that already has applications" },
          { status: 400 },
        );
      }

      db.placementJobs.splice(idx, 1);
      return HttpResponse.json({ message: "Draft job deleted successfully" });
    }),

    // TPO: GET /tpo/jobs/:id/applicants/
    http.get(`${baseUrl}/api/tpo/jobs/:id/applicants/`, async ({ params, request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;

      const db = getMockDb();
      const jobId = Number(params.id);
      const job = db.placementJobs.find((j) => j.job_id === jobId);
      if (!job) {
        return HttpResponse.json({ detail: "Job not found" }, { status: 404 });
      }

      const url = new URL(request.url);
      const regNoFilter = url.searchParams.get("reg_no")?.trim() || null;
      const roundIdRaw = url.searchParams.get("round_id");
      const statusFilter = url.searchParams.get("status")?.trim().toUpperCase() || null;

      let rows = db.placementApplications.filter((a) => a.job_id === jobId);
      if (regNoFilter) {
        rows = rows.filter((a) => a.reg_no === regNoFilter);
      }
      if (roundIdRaw !== null && roundIdRaw !== "") {
        const rid = Number(roundIdRaw);
        if (!Number.isInteger(rid) || !job.recruitment_timeline.some((r) => r.round_id === rid)) {
          return HttpResponse.json({ round_id: "Invalid round ID" }, { status: 400 });
        }
        rows = rows.filter((a) => a.current_round === rid);
      }
      if (statusFilter) {
        rows = rows.filter((a) => a.status === statusFilter);
      }

      const roundNameMap = new Map(job.recruitment_timeline.map((r) => [r.round_id, r.name]));

      const columns = [
        { key: "application_id", label: "Application ID" },
        { key: "reg_no", label: "Registration Number" },
        { key: "name", label: "Student Name" },
        { key: "status", label: "Status" },
        { key: "current_round", label: "Current Round" },
        { key: "applied_at", label: "Applied At" },
        ...job.application_fields.map((f) => ({
          key: `answer_${f.id}`,
          label: f.label,
        })),
      ];

      const formattedRows = rows.map((app) => {
        const record: Record<string, unknown> = {
          application_id: app.application_id,
          reg_no: app.reg_no,
          name: app.student_name,
          status: app.status,
          current_round:
            app.current_round !== null ? (roundNameMap.get(app.current_round) ?? null) : null,
          applied_at: app.applied_at,
        };
        for (const f of job.application_fields) {
          record[`answer_${f.id}`] = app.answers[f.id] ?? null;
        }
        return record;
      });

      return HttpResponse.json({
        job_id: job.job_id,
        company_name: job.company_name,
        job_title: job.job_title,
        total_applications: formattedRows.length,
        columns,
        rows: formattedRows,
      });
    }),

    // TPO: PATCH /tpo/jobs/:id/applicants/
    http.patch(`${baseUrl}/api/tpo/jobs/:id/applicants/`, async ({ params, request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;

      const db = getMockDb();
      const jobId = Number(params.id);
      const job = db.placementJobs.find((j) => j.job_id === jobId);
      if (!job) {
        return HttpResponse.json({ detail: "Job not found" }, { status: 404 });
      }
      if (job.status !== "PUBLISHED" && job.status !== "CLOSED") {
        return HttpResponse.json(
          { message: "Job must be PUBLISHED or CLOSED to update results" },
          { status: 400 },
        );
      }

      const raw = await request.json().catch(() => null);
      if (!isPlainObject(raw)) {
        return HttpResponse.json(["Expected a JSON object"], { status: 400 });
      }

      const regNosRaw = Array.isArray(raw.reg_nos) ? raw.reg_nos : [];
      const regNos = Array.from(
        new Set(regNosRaw.map((r) => String(r).trim()).filter((r) => /^\d{10}$/.test(r))),
      );
      if (regNos.length === 0) {
        return HttpResponse.json(
          { reg_nos: "Provide at least one 10-digit registration number" },
          { status: 400 },
        );
      }

      const targetStatus = String(raw.status ?? "") as
        | "SHORTLISTED"
        | "REJECTED"
        | "SELECTED"
        | "OFFER_DECLINED";
      if (
        targetStatus !== "SHORTLISTED" &&
        targetStatus !== "REJECTED" &&
        targetStatus !== "SELECTED" &&
        targetStatus !== "OFFER_DECLINED"
      ) {
        return HttpResponse.json(
          { status: "Status must be SHORTLISTED, REJECTED, SELECTED, or OFFER_DECLINED" },
          { status: 400 },
        );
      }

      if (targetStatus === "OFFER_DECLINED") {
        if ("round_id" in raw || Boolean(raw.reject_remaining)) {
          return HttpResponse.json(
            { message: "round_id and reject_remaining are not allowed with OFFER_DECLINED" },
            { status: 400 },
          );
        }
        const jobApps = db.placementApplications.filter((a) => a.job_id === jobId);
        const invalidRegNos = regNos.filter((regNo) => {
          const match = jobApps.find((a) => a.reg_no === regNo);
          return !match || match.status !== "SELECTED";
        });
        if (invalidRegNos.length > 0) {
          return HttpResponse.json(
            {
              message: "Only SELECTED applicants can be marked OFFER_DECLINED",
              invalid_reg_nos: invalidRegNos,
            },
            { status: 400 },
          );
        }
        const nowIso = new Date().toISOString();
        for (const app of jobApps) {
          if (regNos.includes(app.reg_no)) {
            app.status = "OFFER_DECLINED";
            app.updated_at = nowIso;
            app.status_history.push({
              status: "OFFER_DECLINED",
              round_id: app.current_round,
              timestamp: nowIso,
              performed_by: auth.account.id,
              performed_by_role: "tpo",
            });
          }
        }
        return HttpResponse.json({
          message: "Offers marked as declined",
          job_id: jobId,
          status: "OFFER_DECLINED",
          updated_count: regNos.length,
          updated_students: regNos,
        });
      }

      const rejectRemaining = Boolean(raw.reject_remaining);
      if (targetStatus === "REJECTED" && rejectRemaining) {
        return HttpResponse.json(
          { reject_remaining: "reject_remaining cannot be true when status is REJECTED" },
          { status: 400 },
        );
      }

      const requestedRoundId =
        raw.round_id === null || raw.round_id === undefined ? null : Number(raw.round_id);
      const timeline = job.recruitment_timeline;

      let requiredSourceStatus: "APPLIED" | "SHORTLISTED" = "APPLIED";
      let requiredSourceRound: number | null = null;
      let nextRound: number | null = null;
      let roundName: string | null = null;

      if (targetStatus === "SHORTLISTED") {
        const roundIdx = timeline.findIndex((r) => r.round_id === requestedRoundId);
        if (roundIdx === -1) {
          return HttpResponse.json({ round_id: "Invalid target round ID" }, { status: 400 });
        }
        nextRound = timeline[roundIdx]?.round_id ?? null;
        roundName = timeline[roundIdx]?.name ?? null;
        if (roundIdx === 0) {
          requiredSourceStatus = "APPLIED";
          requiredSourceRound = null;
        } else {
          requiredSourceStatus = "SHORTLISTED";
          requiredSourceRound = timeline[roundIdx - 1]?.round_id ?? null;
        }
      } else if (targetStatus === "REJECTED") {
        if (requestedRoundId === null) {
          requiredSourceStatus = "APPLIED";
          requiredSourceRound = null;
          nextRound = null;
        } else {
          const round = timeline.find((r) => r.round_id === requestedRoundId);
          if (!round) {
            return HttpResponse.json({ round_id: "Invalid round ID" }, { status: 400 });
          }
          requiredSourceStatus = "SHORTLISTED";
          requiredSourceRound = requestedRoundId;
          nextRound = requestedRoundId;
          roundName = round.name;
        }
      } else if (targetStatus === "SELECTED") {
        if (timeline.length === 0) {
          requiredSourceStatus = "APPLIED";
          requiredSourceRound = null;
          nextRound = null;
        } else {
          const lastRound = timeline[timeline.length - 1];
          requiredSourceStatus = "SHORTLISTED";
          requiredSourceRound = lastRound?.round_id ?? null;
          nextRound = lastRound?.round_id ?? null;
          roundName = lastRound?.name ?? null;
        }
      }

      const jobApps = db.placementApplications.filter((a) => a.job_id === jobId);
      const invalidRegNos: string[] = [];

      for (const regNo of regNos) {
        const match = jobApps.find((a) => a.reg_no === regNo);
        if (
          !match ||
          match.status !== requiredSourceStatus ||
          match.current_round !== requiredSourceRound
        ) {
          invalidRegNos.push(regNo);
        }
      }

      // Atomic validation: if any reg_no is invalid, reject the entire batch
      if (invalidRegNos.length > 0) {
        return HttpResponse.json(
          {
            message: "Some students do not belong to the required recruitment stage",
            invalid_reg_nos: invalidRegNos,
          },
          { status: 400 },
        );
      }

      const nowIso = new Date().toISOString();
      const updatedStudents: string[] = [];
      const rejectedStudents: string[] = [];

      for (const app of jobApps) {
        if (regNos.includes(app.reg_no)) {
          app.status = targetStatus;
          app.current_round = nextRound;
          app.updated_at = nowIso;
          app.status_history.push({
            status: targetStatus,
            round_id: nextRound,
            timestamp: nowIso,
            performed_by: auth.account.id,
            performed_by_role: "tpo",
          });
          updatedStudents.push(app.reg_no);
        } else if (
          rejectRemaining &&
          app.status === requiredSourceStatus &&
          app.current_round === requiredSourceRound
        ) {
          app.status = "REJECTED";
          app.current_round = requiredSourceRound;
          app.updated_at = nowIso;
          app.status_history.push({
            status: "REJECTED",
            round_id: requiredSourceRound,
            timestamp: nowIso,
            performed_by: auth.account.id,
            performed_by_role: "tpo",
          });
          rejectedStudents.push(app.reg_no);
        }
      }

      return HttpResponse.json({
        message: "Recruitment results published successfully",
        job_id: jobId,
        status: targetStatus,
        round_id: nextRound,
        round_name: roundName,
        updated_count: updatedStudents.length,
        rejected_remaining_count: rejectedStudents.length,
        updated_students: updatedStudents,
        rejected_students: rejectedStudents,
      });
    }),

    // Student: GET /api/placement/applications/
    http.get(`${baseUrl}/api/placement/applications/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;

      const db = getMockDb();
      const myApps = db.placementApplications
        .filter((a) => a.reg_no === auth.account.id)
        .map((app) => {
          const job = db.placementJobs.find((j) => j.job_id === app.job_id);
          const round =
            app.current_round !== null
              ? job?.recruitment_timeline.find((r) => r.round_id === app.current_round) ?? null
              : null;
          const editWindowOpen =
            Boolean(job?.edit_allowed) &&
            (!job?.edit_closes_at || new Date(job.edit_closes_at).getTime() > Date.now());
          const canEdit =
            editWindowOpen &&
            (app.status === "APPLIED" || app.status === "SHORTLISTED") &&
            job?.status !== "COMPLETED";
          const canWithdraw =
            (app.status === "APPLIED" || app.status === "SHORTLISTED") &&
            job?.status !== "COMPLETED";
          const completedSet = new Set(app.completed_updates.map(String));
          const pendingUpdatesCount = (job?.updates ?? []).filter(
            (u) => !completedSet.has(String(u.update_id)),
          ).length;

          return {
            application_id: app.application_id,
            job_id: app.job_id,
            company_name: job?.company_name ?? "Company",
            job_title: job?.job_title ?? "Role",
            ctc: job?.ctc ?? null,
            job_status: job?.status ?? "PUBLISHED",
            status: app.status,
            current_round: round
              ? { round_id: round.round_id, name: round.name, date: round.date ?? null }
              : null,
            current_round_id: app.current_round,
            applied_at: app.applied_at,
            updated_at: app.updated_at,
            withdrawn_at: app.withdrawn_at,
            edit_allowed: Boolean(job?.edit_allowed),
            edit_closes_at: job?.edit_closes_at ?? null,
            can_edit: canEdit,
            can_withdraw: canWithdraw,
            pending_updates_count: pendingUpdatesCount,
          };
        });

      return HttpResponse.json({
        total_applications: myApps.length,
        applications: myApps,
      });
    }),

    // Student: GET /api/placement/applications/:jobId/
    http.get(`${baseUrl}/api/placement/applications/:jobId/`, async ({ params, request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;

      const db = getMockDb();
      const jobId = Number(params.jobId);
      const app = db.placementApplications.find(
        (a) => a.job_id === jobId && a.reg_no === auth.account.id,
      );
      if (!app) {
        return HttpResponse.json({ detail: "Application not found" }, { status: 404 });
      }
      const job = db.placementJobs.find((j) => j.job_id === jobId);
      if (!job) {
        return HttpResponse.json({ detail: "Job not found" }, { status: 404 });
      }
      const round =
        app.current_round !== null
          ? job.recruitment_timeline.find((r) => r.round_id === app.current_round) ?? null
          : null;
      const editWindowOpen =
        Boolean(job.edit_allowed) &&
        (!job.edit_closes_at || new Date(job.edit_closes_at).getTime() > Date.now());
      const canEdit =
        editWindowOpen &&
        (app.status === "APPLIED" || app.status === "SHORTLISTED") &&
        job.status !== "COMPLETED";
      const canWithdraw =
        (app.status === "APPLIED" || app.status === "SHORTLISTED") && job.status !== "COMPLETED";
      const completedSet = new Set(app.completed_updates.map(String));
      const pendingUpdatesCount = job.updates.filter(
        (u) => !completedSet.has(String(u.update_id)),
      ).length;

      return HttpResponse.json({
        application_id: app.application_id,
        job_id: app.job_id,
        company_name: job.company_name,
        job_title: job.job_title,
        ctc: job.ctc,
        job_status: job.status,
        status: app.status,
        current_round: round
          ? { round_id: round.round_id, name: round.name, date: round.date ?? null }
          : null,
        current_round_id: app.current_round,
        applied_at: app.applied_at,
        updated_at: app.updated_at,
        withdrawn_at: app.withdrawn_at,
        edit_allowed: Boolean(job.edit_allowed),
        edit_closes_at: job.edit_closes_at ?? null,
        can_edit: canEdit,
        can_withdraw: canWithdraw,
        pending_updates_count: pendingUpdatesCount,
        job_description: job.job_description,
        job_details: job.job_details,
        recruitment_timeline: job.recruitment_timeline,
        answers: app.answers,
        status_history: app.status_history,
        completed_updates: app.completed_updates.map(String),
        application_fields: job.application_fields,
      });
    }),

    // Student: PATCH /api/placement/applications/:jobId/
    http.patch(`${baseUrl}/api/placement/applications/:jobId/`, async ({ params, request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;

      const db = getMockDb();
      const jobId = Number(params.jobId);
      const app = db.placementApplications.find(
        (a) => a.job_id === jobId && a.reg_no === auth.account.id,
      );
      if (!app) {
        return HttpResponse.json({ detail: "Application not found" }, { status: 404 });
      }
      const job = db.placementJobs.find((j) => j.job_id === jobId);
      if (!job) {
        return HttpResponse.json({ detail: "Job not found" }, { status: 404 });
      }

      const raw = (await request.json().catch(() => null)) as {
        action?: string;
        answers?: Record<string, unknown>;
      } | null;

      if (!raw || (raw.action !== "EDIT" && raw.action !== "WITHDRAW" && raw.action !== "DECLINE_OFFER")) {
        return HttpResponse.json(
          { action: "Action must be EDIT, WITHDRAW, or DECLINE_OFFER" },
          { status: 400 },
        );
      }

      const nowIso = new Date().toISOString();
      if (raw.action === "DECLINE_OFFER") {
        if (app.status !== "SELECTED") {
          return HttpResponse.json(
            { message: "Only SELECTED offers can be declined" },
            { status: 400 },
          );
        }
        app.status = "OFFER_DECLINED";
        app.updated_at = nowIso;
        app.status_history.push({
          status: "OFFER_DECLINED",
          round_id: app.current_round,
          timestamp: nowIso,
          performed_by: auth.account.id,
        });
        return HttpResponse.json({
          message: "Offer declined",
          application_id: app.application_id,
          status: "OFFER_DECLINED",
        });
      }
      if (raw.action === "WITHDRAW") {
        if (
          (app.status !== "APPLIED" && app.status !== "SHORTLISTED") ||
          job.status === "COMPLETED"
        ) {
          return HttpResponse.json(
            { message: "Application cannot be withdrawn at this stage" },
            { status: 400 },
          );
        }
        app.status = "WITHDRAWN";
        app.withdrawn_at = nowIso;
        app.updated_at = nowIso;
        app.status_history.push({
          status: "WITHDRAWN",
          round_id: app.current_round,
          timestamp: nowIso,
          performed_by: auth.account.id,
        });
        return HttpResponse.json({
          message: "Application withdrawn successfully",
          application_id: app.application_id,
          status: "WITHDRAWN",
          withdrawn_at: nowIso,
        });
      }

      const editWindowOpen =
        Boolean(job.edit_allowed) &&
        (!job.edit_closes_at || new Date(job.edit_closes_at).getTime() > Date.now());
      if (
        !editWindowOpen ||
        (app.status !== "APPLIED" && app.status !== "SHORTLISTED") ||
        job.status === "COMPLETED"
      ) {
        return HttpResponse.json(
          { message: "Application editing is currently closed" },
          { status: 400 },
        );
      }
      if (!isPlainObject(raw.answers)) {
        return HttpResponse.json({ answers: "Answers object is required" }, { status: 400 });
      }

      app.answers = { ...app.answers, ...raw.answers };
      app.updated_at = nowIso;
      return HttpResponse.json({
        message: "Application updated successfully",
        application_id: app.application_id,
        updated_at: nowIso,
      });
    }),

    // Student: GET /api/placement/applications/:jobId/updates/
    http.get(
      `${baseUrl}/api/placement/applications/:jobId/updates/`,
      async ({ params, request }) => {
        await mockDelay();
        const auth = requireStudent(request);
        if (auth.error) return auth.error;

        const db = getMockDb();
        const jobId = Number(params.jobId);
        const app = db.placementApplications.find(
          (a) => a.job_id === jobId && a.reg_no === auth.account.id,
        );
        const job = db.placementJobs.find((j) => j.job_id === jobId);
        if (!app || !job) {
          return HttpResponse.json({ detail: "Application not found" }, { status: 404 });
        }

        const completedSet = new Set(app.completed_updates.map(String));
        const pending = job.updates
          .filter((u) => !completedSet.has(String(u.update_id)))
          .map((u) => ({
            update_id: String(u.update_id),
            created_at: u.created_at,
            fields: u.fields,
          }));

        return HttpResponse.json({
          job_id: jobId,
          application_id: app.application_id,
          total_pending_updates: pending.length,
          updates: pending,
        });
      },
    ),

    // Student: POST /api/placement/applications/:jobId/updates/
    http.post(
      `${baseUrl}/api/placement/applications/:jobId/updates/`,
      async ({ params, request }) => {
        await mockDelay();
        const auth = requireStudent(request);
        if (auth.error) return auth.error;

        const db = getMockDb();
        const jobId = Number(params.jobId);
        const app = db.placementApplications.find(
          (a) => a.job_id === jobId && a.reg_no === auth.account.id,
        );
        const job = db.placementJobs.find((j) => j.job_id === jobId);
        if (!app || !job) {
          return HttpResponse.json({ detail: "Application not found" }, { status: 404 });
        }

        const raw = (await request.json().catch(() => null)) as {
          update_id?: string | number;
          answers?: Record<string, unknown>;
        } | null;

        if (!raw?.update_id || !isPlainObject(raw.answers)) {
          return HttpResponse.json(
            { message: "update_id and answers are required" },
            { status: 400 },
          );
        }

        const targetUpdate = job.updates.find(
          (u) => String(u.update_id) === String(raw.update_id),
        );
        if (!targetUpdate) {
          return HttpResponse.json({ detail: "Update prompt not found" }, { status: 404 });
        }
        const updateIdStr = String(targetUpdate.update_id);
        if (app.completed_updates.map(String).includes(updateIdStr)) {
          return HttpResponse.json(
            { message: "This update request has already been completed" },
            { status: 400 },
          );
        }

        app.answers = { ...app.answers, ...raw.answers };
        app.completed_updates.push(updateIdStr as unknown as number);
        app.updated_at = new Date().toISOString();

        const completedSet = new Set(app.completed_updates.map(String));
        const pendingUpdatesCount = job.updates.filter(
          (u) => !completedSet.has(String(u.update_id)),
        ).length;

        return HttpResponse.json({
          message: "Additional details submitted successfully",
          application_id: app.application_id,
          update_id: updateIdStr,
          completed_updates: app.completed_updates.map(String),
          pending_updates_count: pendingUpdatesCount,
        });
      },
    ),

    // Student: GET /api/placement/my-placements/
    http.get(`${baseUrl}/api/placement/my-placements/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;

      const db = getMockDb();
      const mine = db.jobPlacements.filter((p) => p.reg_no === auth.account.id);
      const highestCtc = mine.reduce<number | null>((max, p) => {
        if (p.ctc === null) return max;
        return max === null || p.ctc > max ? p.ctc : max;
      }, null);

      return HttpResponse.json({
        is_placed: mine.length > 0,
        total_placements: mine.length,
        highest_ctc: highestCtc,
        placements: mine,
      });
    }),

    // TPO: POST /api/tpo/jobs/:id/updates/
    http.post(`${baseUrl}/api/tpo/jobs/:id/updates/`, async ({ params, request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;

      const db = getMockDb();
      const jobId = Number(params.id);
      const job = db.placementJobs.find((j) => j.job_id === jobId);
      if (!job) {
        return HttpResponse.json({ detail: "Job not found" }, { status: 404 });
      }
      if (job.status !== "PUBLISHED" && job.status !== "CLOSED") {
        return HttpResponse.json(
          { message: "Info updates can only be requested on PUBLISHED or CLOSED jobs" },
          { status: 400 },
        );
      }

      const raw = (await request.json().catch(() => null)) as { fields?: unknown[] } | null;
      if (!raw || !Array.isArray(raw.fields) || raw.fields.length === 0) {
        return HttpResponse.json({ fields: "Provide at least one field" }, { status: 400 });
      }

      const updateId = `upd_${Date.now()}`;
      const createdAt = new Date().toISOString();
      const entry = { update_id: updateId, created_at: createdAt, fields: raw.fields };
      job.updates.push(entry);

      return HttpResponse.json(
        {
          update_id: updateId,
          created_at: createdAt,
          fields: raw.fields,
        },
        { status: 201 },
      );
    }),

    // TPO: GET /api/tpo/jobs/:id/placements/
    http.get(`${baseUrl}/api/tpo/jobs/:id/placements/`, async ({ params, request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;

      const db = getMockDb();
      const jobId = Number(params.id);
      const rows = db.jobPlacements.filter((p) => p.job_id === jobId);
      return HttpResponse.json({
        job_id: jobId,
        total_placements: rows.length,
        rows,
      });
    }),

    // TPO: POST /api/tpo/jobs/:id/placements/
    http.post(`${baseUrl}/api/tpo/jobs/:id/placements/`, async ({ params, request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;

      const db = getMockDb();
      const jobId = Number(params.id);
      const job = db.placementJobs.find((j) => j.job_id === jobId);
      if (!job) {
        return HttpResponse.json({ detail: "Job not found" }, { status: 404 });
      }

      const raw = (await request.json().catch(() => null)) as {
        placements?: Array<{
          reg_no?: string;
          ctc?: number | null;
          stipend?: number | null;
          placement_details?: Record<string, unknown>;
        }>;
      } | null;

      if (!raw || !Array.isArray(raw.placements) || raw.placements.length === 0) {
        return HttpResponse.json(
          { placements: "Provide at least one placement record" },
          { status: 400 },
        );
      }

      const invalidRegNos: string[] = [];
      for (const item of raw.placements) {
        const regNo = String(item.reg_no ?? "").trim();
        const app = db.placementApplications.find(
          (a) => a.job_id === jobId && a.reg_no === regNo,
        );
        if (!app || app.status !== "SELECTED") {
          invalidRegNos.push(regNo);
        }
      }
      if (invalidRegNos.length > 0) {
        return HttpResponse.json(
          {
            message: "Only SELECTED applicants can be confirmed as PLACED",
            invalid_reg_nos: invalidRegNos,
          },
          { status: 400 },
        );
      }

      const nowIso = new Date().toISOString();
      const confirmedStudents: string[] = [];
      for (const item of raw.placements) {
        const regNo = String(item.reg_no ?? "").trim();
        const app = db.placementApplications.find(
          (a) => a.job_id === jobId && a.reg_no === regNo,
        )!;
        app.status = "PLACED";
        app.updated_at = nowIso;
        app.status_history.push({
          status: "PLACED",
          round_id: app.current_round,
          timestamp: nowIso,
          performed_by: auth.account.id,
          performed_by_role: "tpo",
        });

        const nextPlacementId = Math.max(0, ...db.jobPlacements.map((p) => p.placement_id)) + 1;
        db.jobPlacements.push({
          placement_id: nextPlacementId,
          reg_no: regNo,
          job_id: jobId,
          company_name: job.company_name,
          job_title: job.job_title,
          ctc: item.ctc ?? job.ctc ?? null,
          stipend: item.stipend ?? null,
          placement_details: item.placement_details ?? {},
          placed_at: nowIso,
          updated_at: nowIso,
          name: app.student_name,
        });
        confirmedStudents.push(regNo);
      }

      return HttpResponse.json(
        {
          job_id: jobId,
          confirmed_count: confirmedStudents.length,
          confirmed_students: confirmedStudents,
        },
        { status: 201 },
      );
    }),
  ];
}
