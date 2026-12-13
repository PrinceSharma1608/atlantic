/** Centralized TanStack Query key registry per 07-DATA_MODEL_AND_TYPES.md. */
export const qk = {
  me: ["me"] as const,
  dashboard: ["dashboard"] as const,
  profile: ["profile"] as const,
  academics: ["academics"] as const,
  completeness: ["completeness"] as const,
  resumes: ["resumes"] as const,
  cycles: ["cycles"] as const,
  jobs: {
    all: ["jobs"] as const,
    list: (filters: object) => ["jobs", "list", filters] as const,
    detail: (id: number) => ["jobs", "detail", id] as const,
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
