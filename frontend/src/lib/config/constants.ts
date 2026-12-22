export const PAGE_SIZE = 20;
export const MAX_RESUME_BYTES = 2 * 1024 * 1024;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
export const MAX_JSON_BODY_BYTES = 100 * 1024;
export const BFF_JSON_TIMEOUT_MS = 10_000;
export const BFF_UPLOAD_TIMEOUT_MS = 30_000;
export const SEARCH_DEBOUNCE_MS = 300;
export const OTP_LENGTH = 7;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_TTL_SECONDS = 300;
export const RESEND_COOLDOWN_SECONDS = 60;
export const NOTIFICATION_POLL_INTERVAL_MS = 45_000;
export const DEFAULT_COOKIE_MAX_AGE_SECONDS = 60 * 60;
export const SESSION_COOKIE_NAME = "atlantic_session";
export const CSRF_COOKIE_NAME = "atlantic_csrf";
export const DEFAULT_SESSION_TTL_SECONDS = 60 * 60;

export const ALLOWED_PROXY_PREFIXES = [
  "/api/accounts/",
  "/api/biodata/",
  "/api/placement/",
  "/api/tpo/",
  "/api/dash/",
  "/api/files/",
  "/api/notifications/",
  "/api/admin/",
  "/files/",
  "/students/me/dashboard/",
  "/applications/",
  "/offers/",
  "/announcements/",
  "/notifications/",
  "/calendar/",
  "/cycles/",
  "/support/",
  "/admin/",
] as const;

export const DEMO_ACCOUNT = {
  email: "demo.2400000001@muj.manipal.edu",
  password: "Demo@12345",
} as const;

export const SENSITIVE_FIELD_KEYS = ["aadhaar_no", "pan_no", "aadhaarNo", "panNo"] as const;

export const POLLING_INTERVALS_MS = {
  notifications: 45_000,
  dashboard: 60_000,
} as const;
