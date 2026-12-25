import { delay, HttpResponse, http } from "msw";
import { MAX_IMPORT_BYTES } from "@/lib/config/constants";
import { getMockDb, type MockQualification } from "@/mocks/data/seed";
import { findAccountFromAuthHeader } from "./accounts";
import { getScopedStudentState } from "./scope";

async function mockDelay() {
  if (process.env.NODE_ENV === "test") return;
  await delay(140);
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

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function maskTail(val: string, visibleTail = 4): string {
  const maskedLen = Math.max(0, val.length - visibleTail);
  return `${"X".repeat(maskedLen)}${val.slice(maskedLen)}`;
}

const QUAL_TYPES = new Set(["CLASS_10", "CLASS_12", "DIPLOMA", "UG", "PG", "PHD", "OTHER"]);

export function createBiodataHandlers(baseUrl: string) {
  return [
    http.get(`${baseUrl}/api/biodata/options/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const db = getMockDb();
      const scoped = getScopedStudentState(db, auth.account);
      const url = new URL(request.url);
      const degreeId = url.searchParams.get("degree_id");
      const mode = url.searchParams.get("mode");
      const search = (url.searchParams.get("search") ?? "").trim().toLowerCase();

      let programs = [...db.programs];
      if (degreeId) programs = programs.filter((p) => p.degree_id === Number(degreeId));
      if (mode) programs = programs.filter((p) => p.mode.toLowerCase() === mode.toLowerCase());
      if (search) {
        programs = programs.filter((p) =>
          `${p.degree_code ?? ""} ${p.specialization ?? ""}`.toLowerCase().includes(search),
        );
      }

      const filledSems = new Set(
        scoped.academic.semester_results
          .filter((r) => r.sgpa !== null && r.sgpa !== undefined)
          .map((r) => r.semester),
      );
      const availableSemesters = [1, 2, 3, 4, 5, 6, 7, 8]
        .filter((s) => !filledSems.has(s))
        .map((s) => ({ semester: s, credits: 20 }));

      return HttpResponse.json({
        degrees: db.degrees,
        modes: Array.from(new Set(programs.map((p) => p.mode))),
        programs: programs.map((p) => ({
          program_id: p.program_id,
          degree_id: p.degree_id,
          degree_code: p.degree_code ?? "BTECH",
          degree_name: p.degree_name ?? "Bachelor of Technology",
          course_name: p.specialization,
          specialization: p.specialization,
          mode: p.mode,
          max_semesters: 8,
          is_active: true,
          label: `${p.degree_code ?? "BTECH"} — ${p.specialization ?? "General"} — ${p.mode}`,
        })),
        qualification_types: Array.from(QUAL_TYPES).sort(),
        current_program_id: scoped.academic.program_id,
        available_semesters: availableSemesters,
      });
    }),

    http.get(`${baseUrl}/api/biodata/personal/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const scoped = getScopedStudentState(getMockDb(), auth.account);
      return HttpResponse.json(scoped.personal);
    }),

    http.post(`${baseUrl}/api/biodata/personal/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const raw = await request.json().catch(() => null);
      if (!isPlainObject(raw)) {
        return HttpResponse.json(["Expected a JSON object"], { status: 400 });
      }

      const scoped = getScopedStudentState(getMockDb(), auth.account);
      const pendingUpdates: Record<string, string> = {};
      const updatedFields: string[] = [];

      const phoneRegex = /^[6-9]\d{9}$/;
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const dobRegex = /^\d{4}-\d{2}-\d{2}$/;
      const aadhaarRegex = /^[2-9]\d{11}$/;
      const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

      const acceptNullOnly = (
        field: keyof typeof scoped.personal,
        validate: (val: unknown) => string,
      ) => {
        if (!(field in raw)) return;
        if (scoped.personal[field] !== null && scoped.personal[field] !== undefined) return;
        if (raw[field] === null || raw[field] === undefined) return;
        pendingUpdates[field] = validate(raw[field]);
        updatedFields.push(field);
      };

      const acceptEditable = (
        field: keyof typeof scoped.personal,
        validate: (val: unknown) => string,
      ) => {
        if (!(field in raw)) return;
        if (raw[field] === null || raw[field] === undefined) return;
        const nextVal = validate(raw[field]);
        if (scoped.personal[field] !== nextVal) {
          pendingUpdates[field] = nextVal;
          updatedFields.push(field);
        }
      };

      try {
        acceptNullOnly("name", (v) => {
          if (typeof v !== "string" || !v.trim() || v.trim().length > 150) {
            throw { name: "Invalid text length (1-150)" };
          }
          return v.trim();
        });
        acceptEditable("personal_email", (v) => {
          if (typeof v !== "string" || v.trim().length > 254 || !emailRegex.test(v.trim())) {
            throw { personal_email: "Invalid email format" };
          }
          return v.trim();
        });
        acceptEditable("phone_no", (v) => {
          if (typeof v !== "string" || !phoneRegex.test(v.trim())) {
            throw { phone_no: "Invalid format" };
          }
          return v.trim();
        });
        acceptEditable("whatsapp_no", (v) => {
          if (typeof v !== "string" || !phoneRegex.test(v.trim())) {
            throw { whatsapp_no: "Invalid format" };
          }
          return v.trim();
        });
        acceptNullOnly("date_of_birth", (v) => {
          if (typeof v !== "string" || !dobRegex.test(v.trim()) || v.trim() > todayIsoDate()) {
            throw { date_of_birth: "Invalid date of birth" };
          }
          return v.trim();
        });
        acceptNullOnly("gender", (v) => {
          if (typeof v !== "string" || !v.trim() || v.trim().length > 20) {
            throw { gender: "Invalid gender" };
          }
          return v.trim();
        });
        acceptNullOnly("aadhaar_no", (v) => {
          if (typeof v !== "string" || !aadhaarRegex.test(v.trim())) {
            throw { aadhaar_no: "Invalid Aadhaar number" };
          }
          return maskTail(v.trim(), 4);
        });
        acceptNullOnly("pan_no", (v) => {
          const upper = typeof v === "string" ? v.trim().toUpperCase() : "";
          if (!panRegex.test(upper)) {
            throw { pan_no: "Invalid PAN format" };
          }
          return maskTail(upper, 4);
        });
      } catch (errObj) {
        // Atomic rollback: nothing is mutated when any field fails validation.
        return HttpResponse.json(errObj as Record<string, string>, { status: 400 });
      }

      Object.assign(scoped.personal, pendingUpdates);
      if (pendingUpdates.name) {
        auth.account.full_name = pendingUpdates.name;
      }

      return HttpResponse.json({
        message: "Personal details saved",
        updated_fields: updatedFields,
      });
    }),

    http.get(`${baseUrl}/api/biodata/degrees/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      return HttpResponse.json(getMockDb().degrees);
    }),

    http.get(`${baseUrl}/api/biodata/programs/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const degreeIdParam = new URL(request.url).searchParams.get("degree_id");
      let programs = getMockDb().programs;
      if (degreeIdParam !== null && degreeIdParam !== "") {
        const degreeId = Number(degreeIdParam);
        if (!Number.isInteger(degreeId) || degreeId < 1) {
          return HttpResponse.json({ degree_id: "Must be a positive integer" }, { status: 400 });
        }
        programs = programs.filter((p) => p.degree_id === degreeId);
      }
      return HttpResponse.json(programs);
    }),

    http.get(`${baseUrl}/api/biodata/academic/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const scoped = getScopedStudentState(getMockDb(), auth.account);
      return HttpResponse.json(scoped.academic);
    }),

    http.post(`${baseUrl}/api/biodata/academic/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const raw = await request.json().catch(() => null);
      if (!isPlainObject(raw)) {
        return HttpResponse.json(["Expected a JSON object"], { status: 400 });
      }

      const db = getMockDb();
      const scoped = getScopedStudentState(db, auth.account);
      const pendingAcademic: Record<string, unknown> = {};
      const updatedFields: string[] = [];

      let nextAdmission = scoped.academic.admission_year;
      let nextGraduation = scoped.academic.graduation_year;
      let chosenProgram: (typeof db.programs)[number] | undefined;

      try {
        if (
          "program_id" in raw &&
          scoped.academic.program_id === null &&
          raw.program_id !== null &&
          raw.program_id !== undefined
        ) {
          const pid = Number(raw.program_id);
          chosenProgram = db.programs.find((p) => p.program_id === pid);
          if (!Number.isInteger(pid) || !chosenProgram) {
            throw { program_id: "Invalid program" };
          }
          pendingAcademic.program_id = pid;
          updatedFields.push("program_id");
        }

        if (
          "admission_year" in raw &&
          scoped.academic.admission_year === null &&
          raw.admission_year !== null &&
          raw.admission_year !== undefined
        ) {
          const adm = Number(raw.admission_year);
          if (!Number.isInteger(adm) || adm < 1900 || adm > 2100) {
            throw { admission_year: "Invalid year (1900-2100)" };
          }
          nextAdmission = adm;
          pendingAcademic.admission_year = adm;
          updatedFields.push("admission_year");
        }

        if (
          "graduation_year" in raw &&
          scoped.academic.graduation_year === null &&
          raw.graduation_year !== null &&
          raw.graduation_year !== undefined
        ) {
          const grad = Number(raw.graduation_year);
          if (!Number.isInteger(grad) || grad < 1900 || grad > 2100) {
            throw { graduation_year: "Invalid year (1900-2100)" };
          }
          nextGraduation = grad;
          pendingAcademic.graduation_year = grad;
          updatedFields.push("graduation_year");
        }

        if (nextAdmission !== null && nextGraduation !== null && nextGraduation < nextAdmission) {
          throw { graduation_year: "Invalid graduation year" };
        }

        const pendingSemesters: Array<{ semester: number; sgpa: number }> = [];
        if (
          "semester_results" in raw &&
          raw.semester_results !== undefined &&
          raw.semester_results !== null
        ) {
          if (!Array.isArray(raw.semester_results)) {
            throw { semester_results: "Must be an array" };
          }
          for (const item of raw.semester_results) {
            if (!isPlainObject(item)) {
              throw ["Expected a JSON object"];
            }
            if (item.sgpa === null || item.sgpa === undefined) continue;
            const sem = Number(item.semester);
            const sgpa = Number(item.sgpa);
            if (!Number.isInteger(sem) || sem < 1 || sem > 20) {
              throw { semester: "Invalid semester number" };
            }
            if (!Number.isFinite(sgpa) || sgpa < 0 || sgpa > 10) {
              throw { sgpa: "SGPA must be between 0 and 10" };
            }
            const existingSem = scoped.academic.semester_results.find((s) => s.semester === sem);
            if (existingSem && existingSem.sgpa !== null) continue;
            pendingSemesters.push({ semester: sem, sgpa: Number(sgpa.toFixed(2)) });
          }
        }

        // Atomic commit after all validation passes
        Object.assign(scoped.academic, pendingAcademic);
        if (chosenProgram) {
          scoped.academic.degree_id = chosenProgram.degree_id;
          scoped.academic.degree_code = chosenProgram.degree_code;
          scoped.academic.degree_name = chosenProgram.degree_name;
          scoped.academic.specialization = chosenProgram.specialization;
          scoped.academic.mode = chosenProgram.mode;
        }

        const insertedSemesters: number[] = [];
        for (const entry of pendingSemesters) {
          const existing = scoped.academic.semester_results.find(
            (s) => s.semester === entry.semester,
          );
          if (existing) {
            existing.sgpa = entry.sgpa;
          } else {
            scoped.academic.semester_results.push(entry);
          }
          insertedSemesters.push(entry.semester);
        }
        scoped.academic.semester_results.sort((a, b) => a.semester - b.semester);

        return HttpResponse.json({
          message: "Academic details saved",
          updated_fields: updatedFields,
          inserted_semesters: insertedSemesters,
        });
      } catch (errObj) {
        return HttpResponse.json(errObj as Record<string, string>, { status: 400 });
      }
    }),

    http.get(`${baseUrl}/api/biodata/qualifications/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const scoped = getScopedStudentState(getMockDb(), auth.account);
      return HttpResponse.json(scoped.qualifications);
    }),

    http.post(`${baseUrl}/api/biodata/qualifications/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const raw = await request.json().catch(() => null);
      if (!isPlainObject(raw)) {
        return HttpResponse.json(["Expected a JSON object"], { status: 400 });
      }

      const scoped = getScopedStudentState(getMockDb(), auth.account);
      const qIdRaw = raw.qualification_id;

      try {
        let target: MockQualification | null = null;
        let isNew = false;

        if (qIdRaw !== undefined && qIdRaw !== null) {
          const qId = Number(qIdRaw);
          target = scoped.qualifications.find((q) => q.qualification_id === qId) ?? null;
          if (!target) {
            return HttpResponse.json({ detail: "Qualification not found" }, { status: 404 });
          }
          if (target.verified === 1) {
            return HttpResponse.json({
              message: "Qualification already verified",
              qualification_id: qId,
              updated_fields: [],
              attached_files: [],
            });
          }
        } else {
          isNew = true;
          const qType = String(raw.qualification_type ?? "");
          if (!QUAL_TYPES.has(qType)) {
            throw { qualification_type: "Invalid qualification type" };
          }
          if (
            (qType === "CLASS_10" || qType === "CLASS_12") &&
            scoped.qualifications.some((q) => q.qualification_type === qType)
          ) {
            throw { qualification_type: "Qualification already exists" };
          }
          target = {
            qualification_id:
              Math.max(0, ...scoped.qualifications.map((q) => q.qualification_id)) + 1,
            qualification_type: qType as MockQualification["qualification_type"],
            qualification_title: null,
            institution_name: null,
            board_or_university: null,
            admission_year: null,
            passing_year: null,
            percentage: null,
            cgpa: null,
            cgpa_scale: null,
            verified: 0,
            updated_at: new Date().toISOString(),
            documents: [],
          };
        }

        const pendingUpdates: Record<string, unknown> = {};
        const updatedFields: string[] = [];

        const copyNullOnly = (
          field: keyof MockQualification,
          validator: (v: unknown) => unknown,
        ) => {
          if (!(field in raw)) return;
          if (target && target[field] !== null && target[field] !== undefined) return;
          if (raw[field] === null || raw[field] === undefined) return;
          pendingUpdates[field] = validator(raw[field]);
          updatedFields.push(field);
        };

        copyNullOnly("qualification_title", (v) => {
          if (typeof v !== "string" || !v.trim() || v.trim().length > 150) {
            throw { qualification_title: "Invalid length (1-150)" };
          }
          return v.trim();
        });
        copyNullOnly("institution_name", (v) => {
          if (typeof v !== "string" || !v.trim() || v.trim().length > 200) {
            throw { institution_name: "Invalid length (1-200)" };
          }
          return v.trim();
        });
        copyNullOnly("board_or_university", (v) => {
          if (typeof v !== "string" || !v.trim() || v.trim().length > 200) {
            throw { board_or_university: "Invalid length (1-200)" };
          }
          return v.trim();
        });
        copyNullOnly("admission_year", (v) => {
          const yr = Number(v);
          if (!Number.isInteger(yr) || yr < 1900 || yr > 2100) {
            throw { admission_year: "Invalid year (1900-2100)" };
          }
          return yr;
        });
        copyNullOnly("passing_year", (v) => {
          const yr = Number(v);
          if (!Number.isInteger(yr) || yr < 1900 || yr > 2100) {
            throw { passing_year: "Invalid year (1900-2100)" };
          }
          return yr;
        });
        copyNullOnly("percentage", (v) => {
          const pct = Number(v);
          if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
            throw { percentage: "Percentage must be between 0 and 100" };
          }
          return Number(pct.toFixed(2));
        });
        copyNullOnly("cgpa", (v) => {
          const c = Number(v);
          if (!Number.isFinite(c) || c < 0 || c > 999.99) {
            throw { cgpa: "CGPA must be between 0 and 999.99" };
          }
          return Number(c.toFixed(2));
        });
        copyNullOnly("cgpa_scale", (v) => {
          const s = Number(v);
          if (!Number.isFinite(s) || s < 0.01 || s > 999.99) {
            throw { cgpa_scale: "CGPA scale must be between 0.01 and 999.99" };
          }
          return Number(s.toFixed(2));
        });

        const mergedAdm = (pendingUpdates.admission_year ?? target.admission_year) as number | null;
        const mergedPass = (pendingUpdates.passing_year ?? target.passing_year) as number | null;
        if (mergedAdm !== null && mergedPass !== null && mergedPass < mergedAdm) {
          throw { passing_year: "Invalid passing year" };
        }

        const mergedCgpa = (pendingUpdates.cgpa ?? target.cgpa) as number | null;
        const mergedScale = (pendingUpdates.cgpa_scale ?? target.cgpa_scale) as number | null;
        if (mergedCgpa !== null && mergedScale !== null && mergedCgpa > mergedScale) {
          throw { cgpa: "CGPA exceeds its maximum scale" };
        }

        const fileIdsRaw = raw.file_ids;
        let fileIds: number[] = [];
        if (fileIdsRaw !== undefined && fileIdsRaw !== null) {
          if (!Array.isArray(fileIdsRaw)) {
            throw { file_ids: "Must be an array" };
          }
          fileIds = Array.from(new Set(fileIdsRaw.map(Number)));
        }

        if (isNew && fileIds.length === 0) {
          throw { file_ids: "Supporting document required" };
        }

        const resolvedDocs = fileIds.map((fid) => {
          const found = scoped.files.find((f) => f.file_id === fid);
          if (!found) {
            throw { file_ids: `File ${fid} not found` };
          }
          return found;
        });

        for (const [k, v] of Object.entries(pendingUpdates)) {
          (target as unknown as Record<string, unknown>)[k] = v;
        }
        target.updated_at = new Date().toISOString();
        const attachedFiles: number[] = [];
        for (const doc of resolvedDocs) {
          if (!target.documents.some((d) => d.file_id === doc.file_id)) {
            target.documents.push(doc);
            attachedFiles.push(doc.file_id);
          }
        }
        if (isNew) {
          scoped.qualifications.push(target);
        }

        return HttpResponse.json({
          message: "Qualification saved",
          qualification_id: target.qualification_id,
          updated_fields: updatedFields,
          attached_files: attachedFiles,
        });
      } catch (errObj) {
        return HttpResponse.json(errObj as Record<string, string>, { status: 400 });
      }
    }),

    http.delete(`${baseUrl}/api/biodata/qualifications/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const qId = Number(new URL(request.url).searchParams.get("qualification_id"));
      const scoped = getScopedStudentState(getMockDb(), auth.account);
      const target = scoped.qualifications.find((q) => q.qualification_id === qId);
      if (!target) {
        return HttpResponse.json({ detail: "Qualification not found" }, { status: 404 });
      }
      if (target.verified === 1) {
        return HttpResponse.json(
          { detail: "Verified qualification cannot be deleted" },
          { status: 403 },
        );
      }
      scoped.qualifications = scoped.qualifications.filter((q) => q.qualification_id !== qId);
      return HttpResponse.json({
        message: "Qualification deleted",
        qualification_id: qId,
      });
    }),

    http.get(`${baseUrl}/api/biodata/resumes/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const scoped = getScopedStudentState(getMockDb(), auth.account);
      return HttpResponse.json(scoped.resumes);
    }),

    http.post(`${baseUrl}/api/biodata/resumes/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const raw = await request.json().catch(() => null);
      if (!isPlainObject(raw)) {
        return HttpResponse.json(["Expected a JSON object"], { status: 400 });
      }
      const fileIdsRaw = raw.file_ids;
      if (!Array.isArray(fileIdsRaw) || fileIdsRaw.length === 0) {
        return HttpResponse.json({ file_ids: "At least one resume is required" }, { status: 400 });
      }

      const scoped = getScopedStudentState(getMockDb(), auth.account);
      const attachedFiles: number[] = [];
      for (const idVal of fileIdsRaw) {
        const fid = Number(idVal);
        const found = scoped.files.find((f) => f.file_id === fid);
        if (!found) {
          return HttpResponse.json({ file_ids: `File ${fid} not found` }, { status: 400 });
        }
        if (!scoped.resumes.some((r) => r.file_id === fid)) {
          scoped.resumes.unshift(found);
          attachedFiles.push(fid);
        }
      }

      return HttpResponse.json({
        message: "Resumes saved",
        attached_files: attachedFiles,
      });
    }),

    http.delete(`${baseUrl}/api/biodata/resumes/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const fid = Number(new URL(request.url).searchParams.get("file_id"));
      const scoped = getScopedStudentState(getMockDb(), auth.account);
      const before = scoped.resumes.length;
      scoped.resumes = scoped.resumes.filter((r) => r.file_id !== fid);
      if (scoped.resumes.length === before) {
        return HttpResponse.json({ detail: "Resume not found" }, { status: 404 });
      }
      return HttpResponse.json({
        message: "Resume deleted",
        file_id: fid,
      });
    }),

    http.post(`${baseUrl}/api/biodata/resumes/upload/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const formData = await request.formData().catch(() => null);
      const uploadedList = [
        ...(formData?.getAll("files") ?? []),
        ...(formData?.getAll("file") ?? []),
      ].filter((f): f is File => f instanceof File);

      if (uploadedList.length === 0) {
        return HttpResponse.json(
          { files: "Please attach at least one PDF resume" },
          { status: 400 },
        );
      }
      const scoped = getScopedStudentState(getMockDb(), auth.account);
      const attachedIds: number[] = [];
      for (const uploaded of uploadedList) {
        const nextId = Math.max(10, ...scoped.files.map((f) => f.file_id)) + 1;
        const record = {
          file_id: nextId,
          file_name: uploaded.name,
          file_type: uploaded.type || "application/pdf",
          file_size: uploaded.size || 1024,
          uploaded_at: new Date().toISOString(),
        };
        scoped.files.push(record);
        scoped.resumes.push(record);
        attachedIds.push(nextId);
      }
      return HttpResponse.json(
        { message: "Resumes uploaded", attached_files: attachedIds },
        { status: 201 },
      );
    }),

    http.delete(`${baseUrl}/api/biodata/resumes/:fileId/`, async ({ params, request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const fid = Number(params.fileId);
      const scoped = getScopedStudentState(getMockDb(), auth.account);
      const before = scoped.resumes.length;
      scoped.resumes = scoped.resumes.filter((r) => r.file_id !== fid);
      if (scoped.resumes.length === before) {
        return HttpResponse.json({ detail: "Resume not found" }, { status: 404 });
      }
      const usedInQual = scoped.qualifications.some((q) =>
        q.documents.some((d) => d.file_id === fid),
      );
      if (!usedInQual) {
        scoped.files = scoped.files.filter((f) => f.file_id !== fid);
      }
      return HttpResponse.json({
        message: "Resume removed",
        file_id: fid,
        file_record_deleted: !usedInQual,
      });
    }),

    http.get(`${baseUrl}/api/files/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const scoped = getScopedStudentState(getMockDb(), auth.account);
      return HttpResponse.json([...scoped.files].reverse());
    }),

    http.post(`${baseUrl}/api/files/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const formData = await request.formData().catch(() => null);
      const uploaded = formData?.get("file");
      if (!(uploaded instanceof File)) {
        return HttpResponse.json({ file: "Please attach a file" }, { status: 400 });
      }
      if (uploaded.size > MAX_IMPORT_BYTES) {
        return HttpResponse.json({ file: "File exceeds maximum allowed size" }, { status: 413 });
      }
      const scoped = getScopedStudentState(getMockDb(), auth.account);
      const nextId = Math.max(10, ...scoped.files.map((f) => f.file_id)) + 1;
      const record = {
        file_id: nextId,
        file_name: uploaded.name,
        file_type: uploaded.type || "application/pdf",
        file_size: uploaded.size || 1024,
        uploaded_at: new Date().toISOString(),
      };
      scoped.files.push(record);
      return HttpResponse.json(record, { status: 201 });
    }),

    http.get(`${baseUrl}/api/files/:fileId/`, async ({ params, request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const fid = Number(params.fileId);
      const scoped = getScopedStudentState(getMockDb(), auth.account);
      const found = scoped.files.find((f) => f.file_id === fid);
      if (!found) {
        return HttpResponse.json({ detail: "File not found" }, { status: 404 });
      }
      return HttpResponse.json({
        ...found,
        url: `https://example.invalid/presigned/${fid}`,
        expires_in: 300,
      });
    }),

    http.delete(`${baseUrl}/api/files/:fileId/`, async ({ params, request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const fid = Number(params.fileId);
      const scoped = getScopedStudentState(getMockDb(), auth.account);
      scoped.files = scoped.files.filter((f) => f.file_id !== fid);
      return HttpResponse.json({ message: "File deleted", file_id: fid });
    }),

    http.get(`${baseUrl}/api/notifications/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const db = getMockDb();
      const items = db.notifications.map((n) => ({
        notification_id: n.id,
        type: n.kind.toUpperCase(),
        title: n.title,
        message: n.body,
        created_at: n.created_at,
      }));
      return HttpResponse.json({
        notifications: items,
        has_more: false,
      });
    }),

    // Proposed File Manager mock endpoint (legacy alias)
    http.post(`${baseUrl}/files/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const formData = await request.formData().catch(() => null);
      const uploaded = formData?.get("file");
      if (!(uploaded instanceof File)) {
        return HttpResponse.json({ file: "Please attach a file" }, { status: 400 });
      }
      if (uploaded.size > MAX_IMPORT_BYTES) {
        return HttpResponse.json({ file: "File exceeds maximum allowed size" }, { status: 413 });
      }

      const scoped = getScopedStudentState(getMockDb(), auth.account);
      const nextId = Math.max(10, ...scoped.files.map((f) => f.file_id)) + 1;
      const record = {
        file_id: nextId,
        file_name: uploaded.name,
        file_type: uploaded.type || "application/pdf",
        file_size: uploaded.size || 1024,
        uploaded_at: new Date().toISOString(),
      };
      scoped.files.push(record);
      return HttpResponse.json(record, { status: 201 });
    }),

    http.get(`${baseUrl}/api/biodata/correction-requests/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const url = new URL(request.url);
      const statusFilter = url.searchParams.get("status");
      const reqIdFilter = url.searchParams.get("request_id");
      const limit = Number(url.searchParams.get("limit") ?? 50);
      const offset = Number(url.searchParams.get("offset") ?? 0);

      const db = getMockDb();
      let list = db.correctionRequests.filter((r) => r.reg_no === auth.account.id);
      if (statusFilter) list = list.filter((r) => r.status === statusFilter);
      if (reqIdFilter) list = list.filter((r) => r.request_id === Number(reqIdFilter));

      const sliced = list.slice(offset, offset + limit);
      return HttpResponse.json({
        count: list.length,
        limit,
        offset,
        requests: sliced,
      });
    }),

    http.post(`${baseUrl}/api/biodata/correction-requests/`, async ({ request }) => {
      await mockDelay();
      const auth = requireStudent(request);
      if (auth.error) return auth.error;
      const raw = (await request.json().catch(() => null)) as {
        reason?: unknown;
        changes?: unknown;
      } | null;

      if (!raw || typeof raw.reason !== "string" || !raw.reason.trim()) {
        return HttpResponse.json({ reason: "Reason is required" }, { status: 400 });
      }
      if (!isPlainObject(raw.changes) || Object.keys(raw.changes).length === 0) {
        return HttpResponse.json(
          { changes: "At least one proposed change is required" },
          { status: 400 },
        );
      }

      const db = getMockDb();
      const nextId = Math.max(0, ...db.correctionRequests.map((r) => r.request_id)) + 1;
      const createdAt = new Date().toISOString();
      db.correctionRequests.unshift({
        request_id: nextId,
        reg_no: auth.account.id,
        reason: raw.reason.trim(),
        requested_changes: raw.changes,
        status: "PENDING",
        created_at: createdAt,
        resolved_at: null,
        resolved_by: null,
        remark: null,
        resolution: null,
      });

      return HttpResponse.json(
        {
          request_id: nextId,
          status: "PENDING",
          created_at: createdAt,
        },
        { status: 201 },
      );
    }),
  ];
}
