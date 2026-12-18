const inrFormatter = new Intl.NumberFormat("en-IN");

/** Parse number or numeric string (e.g. DRF Decimal string "9.4") into finite number or null. */
export function toFiniteNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Format numeric values (e.g. 9.4 -> "9.40") consistently with fixed decimals. */
export function formatDecimal(
  value: number | string | null | undefined,
  digits = 2,
  fallback = "—",
): string {
  const num = toFiniteNumber(value);
  if (num === null) return fallback;
  return num.toFixed(digits);
}

/** Format CTC in LPA (e.g. ₹12.5 LPA). */
export function formatCtcLpa(ctcLpa: number | null): string {
  if (ctcLpa === null || Number.isNaN(ctcLpa)) return "Not disclosed";
  const formatted = Number.isInteger(ctcLpa) ? String(ctcLpa) : ctcLpa.toFixed(1);
  return `₹${formatted} LPA`;
}

/** Format annual CTC stored in INR (e.g. 1800000 -> "₹18.00 LPA"). */
export function formatInrToLpa(ctcInr: number | string | null | undefined): string {
  const num = toFiniteNumber(ctcInr);
  if (num === null) return "Not disclosed";
  const lpa = num / 100_000;
  return `₹${lpa.toFixed(2)} LPA`;
}

/** Format monthly internship stipend in INR (e.g. ₹40,000 / month). */
export function formatStipend(stipendMonthly: number | null): string {
  if (stipendMonthly === null || Number.isNaN(stipendMonthly)) return "Not disclosed";
  return `₹${inrFormatter.format(stipendMonthly)} / month`;
}

/** Format CGPA/SGPA to two fixed decimals. */
export function formatCgpa(value: number | string | null | undefined): string {
  return formatDecimal(value, 2);
}

/** Format file size cleanly in KB or MB. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}
