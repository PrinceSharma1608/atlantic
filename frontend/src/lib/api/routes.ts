/**
 * Single source of truth for all backend API paths.
 * Verified against `atlan/urls.py` after merging `origin/main` (`8ac06e1`):
 * all Django apps (`accounts`, `biodata`, `placements`, `tpo`, `dash`) mount under `/api/`.
 */
export const API_ROUTES = {
  accounts: {
    signup: "/api/accounts/signup/",
    logon: "/api/accounts/login/",
    resetpw: "/api/accounts/resetpw/",
    validate: "/api/accounts/validateotp/",
    newpw: "/api/accounts/newpw/",
    me: "/api/accounts/me/",
    changePassword: "/api/accounts/change-password/",
    logout: "/api/accounts/logout/",
  },
  biodata: {
    personal: "/api/biodata/personal/",
    academic: "/api/biodata/academic/",
    qualifications: "/api/biodata/qualifications/",
    degrees: "/api/biodata/degrees/",
    programs: "/api/biodata/programs/",
    resumes: "/api/biodata/resumes/",
  },
  placements: {
    jobs: "/api/placement/jobs/",
    apply: (jobId: number) => `/api/placement/jobs/${jobId}/apply/`,
  },
  tpo: {
    createJob: "/api/tpo/jobs/create/",
    jobs: "/api/tpo/jobs/",
    manageJob: (jobId: number) => `/api/tpo/jobs/${jobId}/manage/`,
    applicants: (jobId: number) => `/api/tpo/jobs/${jobId}/applicants/`,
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
