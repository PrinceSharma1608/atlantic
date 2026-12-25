import type { TpoApplicantsColumn, TpoApplicantRow, TpoBulkApplicantActionPayload } from "@/types/domain";

const FORMULA_PREFIX_REGEX = /^[=+\-@]/;
const REG_NO_REGEX = /^\d{10}$/;

/**
 * Guard against spreadsheet formula injection on CSV/XLSX export:
 * prefixes leading `=`, `+`, `-`, or `@` with a single quote `'`.
 */
export function sanitizeSpreadsheetCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const raw = Array.isArray(value)
    ? value.join(", ")
    : typeof value === "object"
      ? JSON.stringify(value)
      : String(value);

  if (FORMULA_PREFIX_REGEX.test(raw)) {
    return `'${raw}`;
  }
  return raw;
}

/** Escape a single cell for RFC 4180 CSV output after applying formula-injection protection. */
export function escapeCsvCell(value: unknown): string {
  const safe = sanitizeSpreadsheetCell(value);
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/** Build a formula-safe CSV string from dynamic TPO applicants columns and rows. */
export function buildApplicantsCsv(
  columns: TpoApplicantsColumn[],
  rows: TpoApplicantRow[],
): string {
  const headerLine = columns.map((c) => escapeCsvCell(c.label)).join(",");
  const dataLines = rows.map((row) =>
    columns.map((c) => escapeCsvCell(row[c.key])).join(","),
  );
  return [headerLine, ...dataLines].join("\r\n");
}

/** Build a formula-safe XLSX workbook bytes array from dynamic TPO applicants columns and rows. */
export async function buildApplicantsXlsxBytes(
  columns: TpoApplicantsColumn[],
  rows: TpoApplicantRow[],
): Promise<Uint8Array> {
  const XLSX = await import("xlsx");
  const aoa: string[][] = [
    columns.map((c) => sanitizeSpreadsheetCell(c.label)),
    ...rows.map((row) => columns.map((c) => sanitizeSpreadsheetCell(row[c.key]))),
  ];
  const sheet = XLSX.utils.aoa_to_sheet(aoa);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Applicants");
  return XLSX.write(workbook, { type: "array", bookType: "xlsx" }) as Uint8Array;
}

export interface ParsedRegNoUpload {
  validRegNos: string[];
  invalidEntries: string[];
  blankCount: number;
  duplicateCount: number;
}

/** Parse a client-side CSV/XLSX sheet for 10-digit string registration numbers without guessing. */
export async function parseRegNoSpreadsheet(file: File): Promise<ParsedRegNoUpload> {
  const XLSX = await import("xlsx");
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array", raw: false });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return { validRegNos: [], invalidEntries: [], blankCount: 0, duplicateCount: 0 };
  }
  const sheet = workbook.Sheets[firstSheetName];
  if (!sheet) {
    return { validRegNos: [], invalidEntries: [], blankCount: 0, duplicateCount: 0 };
  }
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "" });
  if (matrix.length === 0) {
    return { validRegNos: [], invalidEntries: [], blankCount: 0, duplicateCount: 0 };
  }

  // Locate `reg_no` / `registration` column header if present; otherwise use column 0.
  const firstRow = matrix[0] ?? [];
  const headerIdx = firstRow.findIndex((cell) =>
    /reg[_\s]*no|registration/i.test(String(cell ?? "").trim()),
  );
  const colIdx = headerIdx >= 0 ? headerIdx : 0;
  const startRow = headerIdx >= 0 ? 1 : 0;

  const seen = new Set<string>();
  const validRegNos: string[] = [];
  const invalidEntries: string[] = [];
  let blankCount = 0;
  let duplicateCount = 0;

  for (let i = startRow; i < matrix.length; i += 1) {
    const rawCell = matrix[i]?.[colIdx];
    const trimmed = String(rawCell ?? "").trim();
    if (!trimmed) {
      blankCount += 1;
      continue;
    }
    if (!REG_NO_REGEX.test(trimmed)) {
      invalidEntries.push(trimmed);
      continue;
    }
    if (seen.has(trimmed)) {
      duplicateCount += 1;
      continue;
    }
    seen.add(trimmed);
    validRegNos.push(trimmed);
  }

  return { validRegNos, invalidEntries, blankCount, duplicateCount };
}

/** Build a validated JSON payload for PATCH /tpo/jobs/{id}/applicants/. */
export function buildBulkApplicantActionPayload(params: {
  regNos: string[];
  status: "SHORTLISTED" | "REJECTED" | "SELECTED";
  roundId?: number | null;
  rejectRemaining?: boolean;
}): TpoBulkApplicantActionPayload {
  const deduped = Array.from(
    new Set(params.regNos.map((r) => r.trim()).filter((r) => REG_NO_REGEX.test(r))),
  );
  return {
    regNos: deduped,
    status: params.status,
    roundId: params.roundId ?? null,
    rejectRemaining: Boolean(params.rejectRemaining),
  };
}
