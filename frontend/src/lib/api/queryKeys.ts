/** Centralized TanStack Query key registry per 07-DATA_MODEL_AND_TYPES.md. */
export const qk = {
  me: ["me"] as const,
  dashboard: ["dashboard"] as const,
  biodata: {
    personal: ["biodata", "personal"] as const,
    academic: ["biodata", "academic"] as const,
    qualifications: ["biodata", "qualifications"] as const,
    resumes: ["biodata", "resumes"] as const,
    degrees: ["biodata", "degrees"] as const,
    programs: (degreeId?: number | null) => ["biodata", "programs", degreeId ?? "all"] as const,
  },
  cycles: ["cycles"] as const,
  placements: {
    all: ["placements"] as const,
    jobs: ["placements", "jobs"] as const,
    apply: (jobId: number) => ["placements", "apply", jobId] as const,
  },
  tpo: {
    all: ["tpo"] as const,
    jobs: ["tpo", "jobs"] as const,
    applicants: (jobId: number, filters: object) => ["tpo", "applicants", jobId, filters] as const,
  },
  applications: {
    all: ["applications"] as const,
    list: (filters: object) => ["applications", filters] as const,
    detail: (id: number) => ["applications", id] as const,
  },
  offers: ["offers"] as const,
  announcements: (cycleId: number | string) => ["announcements", cycleId] as const,
  notifications: (status: string) => ["notifications", status] as const,
  unread: ["notifications", "unread"] as const,
  calendar: (from: string, to: string) => ["calendar", from, to] as const,
  admin: {
    imports: ["admin", "imports"] as const,
    students: {
      all: ["admin", "students"] as const,
      list: (filters: object) => ["admin", "students", "list", filters] as const,
    },
  },
} as const;
