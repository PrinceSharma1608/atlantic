const inrFormatter = new Intl.NumberFormat("en-IN");

/** Format CTC in LPA (e.g. ₹12.5 LPA). */
export function formatCtcLpa(ctcLpa: number | null): string {
  if (ctcLpa === null || Number.isNaN(ctcLpa)) return "Not disclosed";
  const formatted = Number.isInteger(ctcLpa) ? String(ctcLpa) : ctcLpa.toFixed(1);
  return `₹${formatted} LPA`;
}

/** Format monthly internship stipend in INR (e.g. ₹40,000 / month). */
export function formatStipend(stipendMonthly: number | null): string {
  if (stipendMonthly === null || Number.isNaN(stipendMonthly)) return "Not disclosed";
  return `₹${inrFormatter.format(stipendMonthly)} / month`;
}

/** Format CGPA/SGPA to two fixed decimals. */
export function formatCgpa(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "—";
  return value.toFixed(2);
}

/** Format file size cleanly in KB or MB. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}
