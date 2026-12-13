import { describe, expect, it } from "vitest";
import {
  evaluateRouteGuard,
  resolvePostLoginRoute,
  sanitizeNextPath,
} from "@/lib/auth/guards";
import { decodeJwtPayload, getCookieMaxAgeFromJwt, isJwtExpired } from "@/lib/auth/jwt";

function makeJwt(payload: object): string {
  const encode = (v: object) =>
    btoa(JSON.stringify(v)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.sig`;
}

describe("sanitizeNextPath", () => {
  it("allows safe relative paths", () => {
    expect(sanitizeNextPath("/jobs/12")).toBe("/jobs/12");
    expect(sanitizeNextPath("/jobs?eligible=true")).toBe("/jobs?eligible=true");
  });

  it("blocks open-redirect payloads", () => {
    expect(sanitizeNextPath("https://evil.com")).toBe("/home");
    expect(sanitizeNextPath("//evil.com")).toBe("/home");
    expect(sanitizeNextPath("/\\evil.com")).toBe("/home");
    expect(sanitizeNextPath("javascript:alert(1)")).toBe("/home");
    expect(sanitizeNextPath(null)).toBe("/home");
  });
});

describe("jwt helpers & route guards", () => {
  it("decodes claims and checks expiration accurately (1h default fallback)", () => {
    const now = 1_700_000_000;
    const activeToken = makeJwt({ user_id: "2400000001", role: "student", exp: now + 3600 });
    const expiredToken = makeJwt({ user_id: "2400000001", role: "student", exp: now - 10 });
    const noExpToken = makeJwt({ user_id: "2400000001", role: "student" });

    expect(decodeJwtPayload(activeToken)?.role).toBe("student");
    expect(isJwtExpired(activeToken, now)).toBe(false);
    expect(isJwtExpired(expiredToken, now)).toBe(true);
    expect(isJwtExpired("malformed", now)).toBe(true);
    expect(getCookieMaxAgeFromJwt(activeToken, now)).toBe(3600);

    // JWT without exp claim falls back to 1h (3600s) and is allowed by the route guard
    expect(isJwtExpired(noExpToken, now)).toBe(false);
    expect(getCookieMaxAgeFromJwt(noExpToken, now)).toBe(60 * 60);
    expect(evaluateRouteGuard("/home", "", noExpToken, now)).toEqual({ action: "allow" });
  });

  it("routes post-login users by flags, role (tpo), and safe next", () => {
    expect(
      resolvePostLoginRoute(
        { role: "student", mustChangePassword: true, onboardingComplete: false },
        "/jobs/5",
      ),
    ).toBe("/first-login/set-password");

    expect(
      resolvePostLoginRoute(
        { role: "student", mustChangePassword: false, onboardingComplete: false },
        "/jobs/5",
      ),
    ).toBe("/onboarding");

    expect(
      resolvePostLoginRoute(
        { role: "student", mustChangePassword: false, onboardingComplete: true },
        "/jobs/5",
      ),
    ).toBe("/jobs/5");

    expect(
      resolvePostLoginRoute(
        { role: "tpo", mustChangePassword: false, onboardingComplete: true },
        null,
      ),
    ).toBe("/admin/dashboard");
  });

  it("enforces auth and tpo role prefixes in route guard", () => {
    const now = 1_700_000_000;
    const studentToken = makeJwt({ user_id: "2400000001", role: "student", exp: now + 3600 });
    const tpoToken = makeJwt({ user_id: "TPO0000001", role: "tpo", exp: now + 3600 });

    expect(evaluateRouteGuard("/jobs", "?status=open", null, now)).toEqual({
      action: "redirect",
      location: "/login?next=%2Fjobs%3Fstatus%3Dopen",
    });
    expect(evaluateRouteGuard("/admin/dashboard", "", studentToken, now)).toEqual({
      action: "redirect",
      location: "/home",
    });
    expect(evaluateRouteGuard("/admin/dashboard", "", tpoToken, now)).toEqual({
      action: "allow",
    });
    expect(evaluateRouteGuard("/login", "", tpoToken, now)).toEqual({
      action: "redirect",
      location: "/admin/dashboard",
    });
  });
});
