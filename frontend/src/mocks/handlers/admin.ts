import { delay, HttpResponse, http } from "msw";
import { PAGE_SIZE } from "@/lib/config/constants";
import { getMockDb, type MockAdminStudent } from "@/mocks/data/seed";
import { findAccountFromAuthHeader } from "./accounts";

async function mockDelay() {
  if (process.env.NODE_ENV === "test") return;
  await delay(180);
}

function requireTpo(request: Request) {
  const account = findAccountFromAuthHeader(request);
  if (!account) {
    return { error: HttpResponse.json({ message: "Unauthorized" }, { status: 401 }) };
  }
  if (account.role !== "tpo") {
    return {
      error: HttpResponse.json(
        { message: "Forbidden: Placement Cell (TPO) role required." },
        { status: 403 },
      ),
    };
  }
  return { account };
}

interface ParsedCsvResult {
  mappedColumns: string[];
  rowsTotal: number;
  errors: Array<{ row: number; reg_no?: string; column?: string; message: string }>;
  changes: Array<{
    reg_no: string;
    field: string;
    previous: string | number | null;
    next: string | number | null;
  }>;
  previewRows: Array<{
    reg_no: string;
    cgpa: number | null;
    active_backlogs: number;
    total_backlogs: number;
    semesters: Array<{ semester: number; sgpa: number }>;
    qualifications: Array<{
      type: "10th" | "12th" | "diploma";
      institution: string;
      board: string;
      percentage: number | null;
      cgpa: number | null;
      scale: number | null;
      verified: boolean;
    }>;
  }>;
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function toOptionalNum(raw: string | undefined): number | null {
  if (!raw || raw.trim() === "") return null;
  const parsed = Number(raw.trim());
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function toBool(raw: string | undefined, fallback = true): boolean {
  if (!raw || raw.trim() === "") return fallback;
  const v = raw.trim().toLowerCase();
  return v === "true" || v === "1" || v === "yes";
}

function evaluateCsvRows(text: string, students: MockAdminStudent[]): ParsedCsvResult {
  const lines = text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      mappedColumns: [],
      rowsTotal: 0,
      errors: [{ row: 1, message: "Spreadsheet must contain a header row and at least one data row." }],
      changes: [],
      previewRows: [],
    };
  }

  const headers = parseCsvLine(lines[0]!).map((h) => h.toLowerCase());
  const errors: ParsedCsvResult["errors"] = [];
  const changes: ParsedCsvResult["changes"] = [];
  const previewRows: ParsedCsvResult["previewRows"] = [];

  if (!headers.includes("reg_no")) {
    errors.push({
      row: 1,
      column: "reg_no",
      message: "Missing required column header: reg_no",
    });
    return {
      mappedColumns: headers,
      rowsTotal: lines.length - 1,
      errors,
      changes,
      previewRows,
    };
  }

  for (let i = 1; i < lines.length; i += 1) {
    const rowNumber = i + 1;
    const values = parseCsvLine(lines[i]!);
    const cell = (name: string) => {
      const idx = headers.indexOf(name);
      return idx >= 0 ? values[idx] : undefined;
    };

    const regNo = (cell("reg_no") ?? "").trim();
    if (!/^[A-Za-z0-9]{10}$/.test(regNo)) {
      errors.push({
        row: rowNumber,
        reg_no: regNo || undefined,
        column: "reg_no",
        message: "Registration number (reg_no) must be exactly 10 alphanumeric characters.",
      });
      continue;
    }

    const existing = students.find((s) => s.reg_no === regNo);
    if (!existing) {
      errors.push({
        row: rowNumber,
        reg_no: regNo,
        column: "reg_no",
        message: `No student profile found for reg_no ${regNo}.`,
      });
      continue;
    }

    const cgpa = toOptionalNum(cell("cgpa"));
    if (cgpa !== null && (Number.isNaN(cgpa) || cgpa < 0 || cgpa > 10)) {
      errors.push({
        row: rowNumber,
        reg_no: regNo,
        column: "cgpa",
        message: "CGPA must be a number between 0.00 and 10.00.",
      });
      continue;
    }

    const activeBacklogs = toOptionalNum(cell("active_backlogs")) ?? existing.active_backlogs;
    const totalBacklogs = toOptionalNum(cell("total_backlogs")) ?? existing.total_backlogs;
    if (
      Number.isNaN(activeBacklogs) ||
      activeBacklogs < 0 ||
      !Number.isInteger(activeBacklogs)
    ) {
      errors.push({
        row: rowNumber,
        reg_no: regNo,
        column: "active_backlogs",
        message: "active_backlogs must be a non-negative whole number.",
      });
      continue;
    }
    if (
      Number.isNaN(totalBacklogs) ||
      totalBacklogs < activeBacklogs ||
      !Number.isInteger(totalBacklogs)
    ) {
      errors.push({
        row: rowNumber,
        reg_no: regNo,
        column: "total_backlogs",
        message: "total_backlogs must be >= active_backlogs.",
      });
      continue;
    }

    const semesters: Array<{ semester: number; sgpa: number }> = [];
    let sgpaInvalid = false;
    for (let sem = 1; sem <= 8; sem += 1) {
      const rawSgpa = cell(`sem${sem}_sgpa`);
      if (rawSgpa !== undefined && rawSgpa !== "") {
        const sgpa = Number(rawSgpa);
        if (!Number.isFinite(sgpa) || sgpa < 0 || sgpa > 10) {
          errors.push({
            row: rowNumber,
            reg_no: regNo,
            column: `sem${sem}_sgpa`,
            message: `sem${sem}_sgpa must be between 0.00 and 10.00.`,
          });
          sgpaInvalid = true;
          break;
        }
        semesters.push({ semester: sem, sgpa });
      }
    }
    if (sgpaInvalid) continue;

    const qualifications: ParsedCsvResult["previewRows"][number]["qualifications"] = [];
    for (const qType of ["10th", "12th"] as const) {
      const inst = cell(`${qType}_institution`);
      const board = cell(`${qType}_board`);
      const pct = toOptionalNum(cell(`${qType}_percentage`));
      const qCgpa = toOptionalNum(cell(`${qType}_cgpa`));
      const qScale = toOptionalNum(cell(`${qType}_scale`));
      const qVerified = toBool(cell(`${qType}_verified`), true);
      if (inst || board || pct !== null || qCgpa !== null) {
        if (pct !== null && (Number.isNaN(pct) || pct < 0 || pct > 100)) {
          errors.push({
            row: rowNumber,
            reg_no: regNo,
            column: `${qType}_percentage`,
            message: `${qType}_percentage must be between 0 and 100.`,
          });
          sgpaInvalid = true;
          break;
        }
        qualifications.push({
          type: qType,
          institution: inst ?? "MUJ Verified School",
          board: board ?? "CBSE",
          percentage: pct,
          cgpa: qCgpa,
          scale: qScale,
          verified: qVerified,
        });
      }
    }
    if (sgpaInvalid) continue;

    if (cgpa !== null && cgpa !== existing.cgpa) {
      changes.push({ reg_no: regNo, field: "cgpa", previous: existing.cgpa, next: cgpa });
    }
    if (activeBacklogs !== existing.active_backlogs) {
      changes.push({
        reg_no: regNo,
        field: "active_backlogs",
        previous: existing.active_backlogs,
        next: activeBacklogs,
      });
    }
    if (totalBacklogs !== existing.total_backlogs) {
      changes.push({
        reg_no: regNo,
        field: "total_backlogs",
        previous: existing.total_backlogs,
        next: totalBacklogs,
      });
    }
    for (const sem of semesters) {
      const prevSem = existing.semesters.find((s) => s.semester === sem.semester)?.sgpa ?? null;
      if (prevSem !== sem.sgpa) {
        changes.push({
          reg_no: regNo,
          field: `sem${sem.semester}_sgpa`,
          previous: prevSem,
          next: sem.sgpa,
        });
      }
    }
    for (const q of qualifications) {
      const prevQ = existing.qualifications.find((item) => item.type === q.type);
      if (q.percentage !== null && prevQ?.percentage !== q.percentage) {
        changes.push({
          reg_no: regNo,
          field: `${q.type}_percentage`,
          previous: prevQ?.percentage ?? null,
          next: q.percentage,
        });
      }
    }

    previewRows.push({
      reg_no: regNo,
      cgpa: cgpa ?? existing.cgpa,
      active_backlogs: activeBacklogs,
      total_backlogs: totalBacklogs,
      semesters,
      qualifications,
    });
  }

  return {
    mappedColumns: headers,
    rowsTotal: lines.length - 1,
    errors,
    changes,
    previewRows,
  };
}

function buildFallbackXlsxDryRun(fileName: string, students: MockAdminStudent[]): ParsedCsvResult {
  const first = students[0]!;
  const second = students[1]!;
  const hasErrors = /error|invalid|bad/i.test(fileName);
  const mappedColumns = [
    "reg_no",
    "cgpa",
    "active_backlogs",
    "total_backlogs",
    "sem1_sgpa",
    "sem2_sgpa",
    "sem3_sgpa",
    "sem4_sgpa",
    "10th_institution",
    "10th_board",
    "10th_percentage",
    "12th_institution",
    "12th_board",
    "12th_percentage",
  ];

  const previewRows: ParsedCsvResult["previewRows"] = [
    {
      reg_no: first.reg_no,
      cgpa: 8.82,
      active_backlogs: 0,
      total_backlogs: 0,
      semesters: [
        { semester: 1, sgpa: 9.12 },
        { semester: 2, sgpa: 8.65 },
        { semester: 3, sgpa: 8.48 },
        { semester: 4, sgpa: 9.02 },
      ],
      qualifications: first.qualifications.map((q) => ({
        type: q.type,
        institution: q.institution,
        board: q.board,
        percentage: q.percentage,
        cgpa: q.cgpa,
        scale: q.scale,
        verified: true,
      })),
    },
    {
      reg_no: second.reg_no,
      cgpa: 8.75,
      active_backlogs: 0,
      total_backlogs: 0,
      semesters: [{ semester: 4, sgpa: 8.9 }],
      qualifications: second.qualifications.map((q) => ({
        type: q.type,
        institution: q.institution,
        board: q.board,
        percentage: q.percentage,
        cgpa: q.cgpa,
        scale: q.scale,
        verified: true,
      })),
    },
  ];

  const changes: ParsedCsvResult["changes"] = [
    { reg_no: first.reg_no, field: "cgpa", previous: first.cgpa, next: 8.82 },
    { reg_no: first.reg_no, field: "sem4_sgpa", previous: 8.55, next: 9.02 },
    { reg_no: second.reg_no, field: "cgpa", previous: second.cgpa, next: 8.75 },
  ];

  const errors = hasErrors
    ? [
        {
          row: 4,
          reg_no: "2499999999",
          column: "reg_no",
          message: "No student profile found for reg_no 2499999999.",
        },
        {
          row: 5,
          reg_no: "2400000003",
          column: "cgpa",
          message: "CGPA must be a number between 0.00 and 10.00.",
        },
      ]
    : [];

  return {
    mappedColumns,
    rowsTotal: previewRows.length + errors.length,
    errors,
    changes,
    previewRows,
  };
}

export function createAdminHandlers(baseUrl: string) {
  return [
    http.post(`${baseUrl}/admin/imports/academics/`, async ({ request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;

      const url = new URL(request.url);
      const dryRun = url.searchParams.get("dry_run") !== "false";

      const formData = await request.formData();
      const uploaded = formData.get("file");
      if (!(uploaded instanceof File)) {
        return HttpResponse.json({ message: "Please attach an Excel or CSV file." }, { status: 400 });
      }

      const db = getMockDb();
      const lowerName = uploaded.name.toLowerCase();
      const isCsv = lowerName.endsWith(".csv") || uploaded.type.includes("csv");
      const parsed = isCsv
        ? evaluateCsvRows(await uploaded.text(), db.adminStudents)
        : buildFallbackXlsxDryRun(uploaded.name, db.adminStudents);

      if (dryRun) {
        return HttpResponse.json({
          dry_run: true,
          file_name: uploaded.name,
          rows_total: parsed.rowsTotal,
          rows_valid: parsed.previewRows.length,
          rows_invalid: parsed.errors.length,
          mapped_columns: parsed.mappedColumns,
          errors: parsed.errors,
          changes: parsed.changes,
          preview_rows: parsed.previewRows,
        });
      }

      if (parsed.previewRows.length === 0) {
        return HttpResponse.json(
          { message: "No valid rows to commit. Fix row errors before confirming." },
          { status: 400 },
        );
      }

      const nowIso = new Date().toISOString();
      for (const row of parsed.previewRows) {
        const target = db.adminStudents.find((s) => s.reg_no === row.reg_no);
        if (!target) continue;
        if (row.cgpa !== null) target.cgpa = row.cgpa;
        target.active_backlogs = row.active_backlogs;
        target.total_backlogs = row.total_backlogs;
        for (const sem of row.semesters) {
          const existingSem = target.semesters.find((s) => s.semester === sem.semester);
          if (existingSem) existingSem.sgpa = sem.sgpa;
          else target.semesters.push({ semester: sem.semester, sgpa: sem.sgpa });
        }
        target.semesters.sort((a, b) => a.semester - b.semester);
        for (const q of row.qualifications) {
          const existingQ = target.qualifications.find((item) => item.type === q.type);
          if (existingQ) {
            existingQ.institution = q.institution;
            existingQ.board = q.board;
            existingQ.percentage = q.percentage;
            existingQ.cgpa = q.cgpa;
            existingQ.scale = q.scale;
            existingQ.verified = q.verified;
          } else {
            target.qualifications.push({
              id: Date.now() + target.qualifications.length,
              ...q,
            });
          }
        }
        target.profile_verified = true;
        target.verified_at = nowIso;
      }

      const nextId = (db.importHistory[0]?.id ?? 100) + 1;
      db.importHistory.unshift({
        id: nextId,
        file_name: uploaded.name,
        uploaded_by: auth.account.email,
        rows_total: parsed.rowsTotal,
        rows_updated: parsed.previewRows.length,
        errors_count: parsed.errors.length,
        status: parsed.errors.length > 0 ? "partial" : "completed",
        created_at: nowIso,
      });

      return HttpResponse.json({
        dry_run: false,
        import_id: nextId,
        file_name: uploaded.name,
        rows_total: parsed.rowsTotal,
        rows_updated: parsed.previewRows.length,
        created_at: nowIso,
      });
    }),

    http.get(`${baseUrl}/admin/imports/`, async ({ request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;
      return HttpResponse.json(getMockDb().importHistory);
    }),

    http.get(`${baseUrl}/admin/students/`, async ({ request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;

      const url = new URL(request.url);
      const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
      const verifiedParam = url.searchParams.get("profile_verified");
      const flaggedParam = url.searchParams.get("flagged");
      const page = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
      const pageSize = Math.max(
        1,
        Number.parseInt(url.searchParams.get("page_size") ?? String(PAGE_SIZE), 10) || PAGE_SIZE,
      );

      let items = [...getMockDb().adminStudents];
      if (q) {
        items = items.filter(
          (s) =>
            s.reg_no.toLowerCase().includes(q) ||
            s.full_name.toLowerCase().includes(q) ||
            s.muj_email.toLowerCase().includes(q) ||
            s.specialization.toLowerCase().includes(q),
        );
      }
      if (verifiedParam === "true") {
        items = items.filter((s) => s.profile_verified);
      } else if (verifiedParam === "false") {
        items = items.filter((s) => !s.profile_verified);
      }
      if (flaggedParam === "true") {
        items = items.filter((s) => s.flag.is_flagged);
      }

      const start = (page - 1) * pageSize;
      const results = items.slice(start, start + pageSize);
      return HttpResponse.json({
        count: items.length,
        next: start + pageSize < items.length ? `?page=${page + 1}` : null,
        previous: page > 1 ? `?page=${page - 1}` : null,
        results,
      });
    }),

    http.patch(`${baseUrl}/admin/students/:regNo/flag/`, async ({ params, request }) => {
      await mockDelay();
      const auth = requireTpo(request);
      if (auth.error) return auth.error;

      const body = (await request.json()) as { is_flagged?: boolean; comment?: string };
      const target = getMockDb().adminStudents.find((s) => s.reg_no === String(params.regNo));
      if (!target) {
        return HttpResponse.json({ message: "Student not found" }, { status: 404 });
      }
      target.flag = {
        is_flagged: Boolean(body.is_flagged),
        comment: (body.comment ?? "").trim(),
      };
      return HttpResponse.json(target);
    }),
  ];
}
