/** Product mapping from degree_code to editable/expected semester SGPA slots. */
export const DEGREE_SEMESTER_COUNT: Record<string, number> = {
  BTECH: 8,
  MTECH: 4,
  MCA: 4,
  BCA: 6,
  BBA: 6,
  MBA: 4,
};

export const DEFAULT_SEMESTER_COUNT = 8;

/** Return semester slot count for a degree_code (e.g. BTECH -> 8, default 8). */
export function getSemesterCountForDegree(degreeCode?: string | null): number {
  if (!degreeCode) return DEFAULT_SEMESTER_COUNT;
  const normalized = degreeCode.trim().toUpperCase();
  return DEGREE_SEMESTER_COUNT[normalized] ?? DEFAULT_SEMESTER_COUNT;
}
