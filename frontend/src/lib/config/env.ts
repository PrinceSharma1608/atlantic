/** Client-safe public environment helpers and server-only config getters. */
export const publicEnv = {
  appName: process.env.NEXT_PUBLIC_APP_NAME ?? "MUJ ATLANTIC",
  useMocks: process.env.NEXT_PUBLIC_USE_MOCKS === "true",
  fileManagerReady: process.env.NEXT_PUBLIC_FILE_MANAGER_READY === "true",
  sentryDsn: process.env.NEXT_PUBLIC_SENTRY_DSN ?? "",
} as const;

/** Server-only configuration; throws clearly if accessed in the browser. */
export function getServerEnv() {
  if (typeof window !== "undefined") {
    throw new Error("getServerEnv() must not be called in browser code");
  }
  return {
    backendUrl: (process.env.BACKEND_URL ?? "http://127.0.0.1:8000").replace(/\/+$/, ""),
    sessionCookieName: process.env.SESSION_COOKIE_NAME ?? "atlantic_session",
    allowedEmailDomain: process.env.ALLOWED_EMAIL_DOMAIN ?? "muj.manipal.edu",
    useMocks: process.env.NEXT_PUBLIC_USE_MOCKS === "true",
  } as const;
}
