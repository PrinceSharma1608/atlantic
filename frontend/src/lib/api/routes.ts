/**
 * Single source of truth for all backend API paths.
 * Verified against `atlan/urls.py` in `github.com/PrinceSharma1608/atlantic`:
 * - Biodata mounts at `/biodata/`
 * - Student placements mount at `/placements/` (doc used `/api/placement/`)
 * - TPO management mounts at `/tpo/` (doc used `/api/tpo/`)
 */
export const API_ROUTES = {
  accounts: {
    signup: "/accounts/signup/",
    logon: "/accounts/logon/",
    resetpw: "/accounts/resetpw/",
    validate: "/accounts/validate/",
    newpw: "/accounts/newpw/",
    me: "/accounts/me/",
    changePassword: "/accounts/change-password/",
  },
  biodata: {
    personal: "/biodata/personal/",
    academic: "/biodata/academic/",
    qualifications: "/biodata/qualifications/",
    degrees: "/biodata/degrees/",
    programs: "/biodata/programs/",
    resumes: "/biodata/resumes/",
  },
  placements: {
    jobs: "/placements/jobs/",
    apply: (jobId: number) => `/placements/jobs/${jobId}/apply/`,
  },
  tpo: {
    createJob: "/tpo/jobs/create/",
    jobs: "/tpo/jobs/",
    manageJob: (jobId: number) => `/tpo/jobs/${jobId}/manage/`,
    applicants: (jobId: number) => `/tpo/jobs/${jobId}/applicants/`,
  },
  files: {
    upload: "/files/",
  },
  // Mocked-only endpoints (pending backend implementation)
  mocked: {
    dashboard: "/students/me/dashboard/",
    applications: "/applications/",
    applicationWithdraw: (id: number) => `/applications/${id}/withdraw/`,
    offers: "/offers/",
    offerAccept: (id: number) => `/offers/${id}/accept/`,
    offerDecline: (id: number) => `/offers/${id}/decline/`,
    announcements: "/announcements/",
    notifications: "/notifications/",
    notificationsUnreadCount: "/notifications/unread-count/",
    notificationRead: (id: number) => `/notifications/${id}/read/`,
    notificationsReadAll: "/notifications/read-all/",
    calendarEvents: "/calendar/events/",
    cycles: "/cycles/",
    supportRequests: "/support/requests/",
    adminStudents: "/admin/students/",
    adminStudentFlag: (regNo: string) => `/admin/students/${regNo}/flag/`,
    adminImports: "/admin/imports/",
    adminImportsAcademics: "/admin/imports/academics/",
  },
} as const;
