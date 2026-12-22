import type { Role, StaffRole, User } from "@/types/domain";
import { DEFAULT_COOKIE_MAX_AGE_SECONDS } from "@/lib/config/constants";

export interface JwtClaims {
  exp?: number;
  iat?: number;
  user_id?: string | number;
  sub?: string | number;
  role?: Role;
  staff_role?: StaffRole | null;
  email?: string;
  full_name?: string;
  must_change_password?: boolean;
  onboarding_step?: number;
  onboarding_complete?: boolean;
}

function decodeBase64Url(segment: string): string {
  const padded = segment.replace(/-/g, "+").replace(/_/g, "/").padEnd(
    segment.length + ((4 - (segment.length % 4)) % 4),
    "=",
  );
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Decode JWT payload claims without verifying signature (signature is verified by backend). */
export function decodeJwtPayload(token: string | null | undefined): JwtClaims | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const json = decodeBase64Url(parts[1]);
    const parsed: unknown = JSON.parse(json);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return null;
    }
    return parsed as JwtClaims;
  } catch {
    return null;
  }
}

/** Return true if token is malformed or its `exp` claim is in the past. */
export function isJwtExpired(
  token: string | null | undefined,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  const claims = decodeJwtPayload(token);
  if (!claims) return true;
  if (typeof claims.exp !== "number") return false;
  return claims.exp <= nowSeconds;
}

/** Derive cookie Max-Age from JWT `exp`, falling back to 1 hour. */
export function getCookieMaxAgeFromJwt(
  token: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): number {
  const claims = decodeJwtPayload(token);
  if (claims && typeof claims.exp === "number" && claims.exp > nowSeconds) {
    return claims.exp - nowSeconds;
  }
  return DEFAULT_COOKIE_MAX_AGE_SECONDS;
}

/** Derive User identity (`id`, `role`) from JWT claims and default name/onboarding flags. */
export function userFromJwtClaims(claims: JwtClaims): User {
  const rawId = claims.user_id ?? claims.sub ?? "";

  return {
    id: rawId,
    email: claims.email ?? "",
    role: claims.role === "tpo" ? "tpo" : "student",
    staffRole: claims.staff_role ?? null,
    fullName: claims.full_name ?? "",
    mustChangePassword: Boolean(claims.must_change_password),
    onboardingStep: typeof claims.onboarding_step === "number" ? claims.onboarding_step : 0,
    onboardingComplete: Boolean(claims.onboarding_complete),
  };
}
