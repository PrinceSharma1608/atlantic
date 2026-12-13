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
  it("decodes claims and checks expiration accurately", () => {
    const now = 1_700_000_000;
    const activeToken = makeJwt({ role: "student", exp: now + 3600 });
    const expiredToken = makeJwt({ role: "student", exp: now - 10 });
    const noExpToken = makeJwt({ role: "student", email: "student.2400000001@muj.manipal.edu" });

    expect(decodeJwtPayload(activeToken)?.role).toBe("student");
    expect(isJwtExpired(activeToken, now)).toBe(false);
    expect(isJwtExpired(expiredToken, now)).toBe(true);
    expect(isJwtExpired("malformed", now)).toBe(true);
    expect(getCookieMaxAgeFromJwt(activeToken, now)).toBe(3600);

    // JWT without exp claim falls back to 8h (28800s) and is allowed by the route guard
    expect(isJwtExpired(noExpToken, now)).toBe(false);
    expect(getCookieMaxAgeFromJwt(noExpToken, now)).toBe(8 * 60 * 60);
    expect(evaluateRouteGuard("/home", "", noExpToken, now)).toEqual({ action: "allow" });
  });

  it("routes post-login users by flags and safe next", () => {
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
  });

  it("enforces auth and admin role prefixes in route guard", () => {
    const now = 1_700_000_000;
    const studentToken = makeJwt({ role: "student", exp: now + 3600 });
    const adminToken = makeJwt({ role: "admin", exp: now + 3600 });

    expect(evaluateRouteGuard("/jobs", "?status=open", null, now)).toEqual({
      action: "redirect",
      location: "/login?next=%2Fjobs%3Fstatus%3Dopen",
    });
    expect(evaluateRouteGuard("/admin/dashboard", "", studentToken, now)).toEqual({
      action: "redirect",
      location: "/home",
    });
    expect(evaluateRouteGuard("/admin/dashboard", "", adminToken, now)).toEqual({
      action: "allow",
    });
    expect(evaluateRouteGuard("/login", "", studentToken, now)).toEqual({
      action: "redirect",
      location: "/home",
    });
  });
});
