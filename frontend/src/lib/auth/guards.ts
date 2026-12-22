import type { User } from "@/types/domain";
import { decodeJwtPayload, isJwtExpired } from "./jwt";

const AUTH_ROUTES = ["/login", "/signup", "/forgot-password"];
const PROTECTED_PREFIXES = [
  "/home",
  "/jobs",
  "/applications",
  "/placements",
  "/corrections",
  "/calendar",
  "/notifications",
  "/announcements",
  "/profile",
  "/offers",
  "/help",
  "/onboarding",
  "/first-login",
  "/select-role",
  "/report-issue",
  "/app-admin",
  "/admin",
];

/**
 * Validate a `next` redirect target strictly so open redirects are impossible.
 * Allows only relative paths starting with a single `/`.
 */
export function sanitizeNextPath(
  nextParam: string | null | undefined,
  fallback = "/home",
): string {
  if (!nextParam || typeof nextParam !== "string") return fallback;
  const trimmed = nextParam.trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return fallback;
  if (/[\x00-\x1f\x7f]/.test(trimmed)) return fallback;
  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

/** Determine destination route after authentication from user flags and safe `next`. */
export function resolvePostLoginRoute(
  user: Pick<User, "role" | "staffRole" | "mustChangePassword" | "onboardingComplete">,
  nextParam?: string | null,
): string {
  if (user.mustChangePassword) {
    return "/change-password";
  }
  if (user.role === "tpo") {
    if (user.staffRole === "Admin") {
      return sanitizeNextPath(nextParam, "/app-admin");
    }
    return sanitizeNextPath(nextParam, "/admin/dashboard");
  }
  if (!user.onboardingComplete) {
    return "/onboarding";
  }
  return sanitizeNextPath(nextParam, "/home");
}

export type RouteGuardDecision =
  | { action: "allow" }
  | { action: "redirect"; location: string };

/** Pure route-guard evaluation used by Next.js proxy and unit tests. */
export function evaluateRouteGuard(
  pathname: string,
  search: string,
  token: string | null | undefined,
  nowSeconds = Math.floor(Date.now() / 1000),
): RouteGuardDecision {
  const hasValidSession = Boolean(token) && !isJwtExpired(token, nowSeconds);
  const claims = hasValidSession ? decodeJwtPayload(token) : null;

  const isAuthRoute = AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );

  if (isAuthRoute) {
    if (hasValidSession) {
      const target =
        claims?.role === "tpo"
          ? claims?.staff_role === "Admin"
            ? "/app-admin"
            : "/admin/dashboard"
          : "/home";
      return { action: "redirect", location: target };
    }
    return { action: "allow" };
  }

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (!isProtected) {
    return { action: "allow" };
  }

  if (!hasValidSession) {
    const fullTarget = `${pathname}${search}`;
    const nextQuery = pathname === "/home" ? "" : `?next=${encodeURIComponent(fullTarget)}`;
    return { action: "redirect", location: `/login${nextQuery}` };
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    if (claims?.role !== "tpo") {
      return { action: "redirect", location: "/home" };
    }
    return { action: "allow" };
  }

  if (claims?.role === "tpo") {
    return { action: "redirect", location: "/admin/dashboard" };
  }

  return { action: "allow" };
}
