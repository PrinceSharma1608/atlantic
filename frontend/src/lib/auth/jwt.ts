import type { Role, User } from "@/types/domain";
import { DEFAULT_COOKIE_MAX_AGE_SECONDS } from "@/lib/config/constants";

export interface JwtClaims {
  exp?: number;
  iat?: number;
  user_id?: number;
  sub?: string | number;
  email?: string;
  role?: Role;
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

/** Derive cookie Max-Age from JWT `exp`, falling back to 8 hours. */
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

/** Derive a fallback User object from JWT claims when `/accounts/me/` is unavailable. */
export function userFromJwtClaims(claims: JwtClaims): User {
  const numericId =
    typeof claims.user_id === "number"
      ? claims.user_id
      : typeof claims.sub === "number"
        ? claims.sub
        : Number(claims.sub) || 0;

  return {
    id: numericId,
    email: claims.email ?? "",
    role: claims.role === "admin" ? "admin" : "student",
    fullName: claims.full_name ?? "Student",
    mustChangePassword: Boolean(claims.must_change_password),
    onboardingStep: typeof claims.onboarding_step === "number" ? claims.onboarding_step : 0,
    onboardingComplete: Boolean(claims.onboarding_complete),
  };
}
