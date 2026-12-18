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
      if ("ctc" in raw && (typeof raw.ctc === "number" || raw.ctc === null)) job.ctc = raw.ctc;
      if (isPlainObject(raw.job_details)) job.job_details = raw.job_details;
      if (Array.isArray(raw.application_fields)) {
        job.application_fields = raw.application_fields as MockPlacementJob["application_fields"];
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

      const targetStatus = String(raw.status ?? "") as "SHORTLISTED" | "REJECTED" | "SELECTED";
      if (
        targetStatus !== "SHORTLISTED" &&
        targetStatus !== "REJECTED" &&
        targetStatus !== "SELECTED"
      ) {
        return HttpResponse.json(
          { status: "Status must be SHORTLISTED, REJECTED, or SELECTED" },
          { status: 400 },
        );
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
  ];
}
