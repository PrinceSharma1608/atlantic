import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { decodeProfileMeta, encodeProfileMeta } from "@/lib/auth/session-meta";
import { isAllowedProxyPath } from "@/lib/bff/proxy-utils";
import { formatServerTiming } from "@/lib/bff/server-timing";
import { proxy } from "@/proxy";

describe("Security & performance invariants", () => {
  it("signs and verifies atlantic_profile_meta bound to user id and expiry", () => {
    const encoded = encodeProfileMeta(
      {
        sub: "2427030215",
        email: "disha.2427030215@muj.manipal.edu",
        fullName: "Disha Chopra",
        onboardingStep: 3,
        onboardingComplete: true,
      },
      300,
    );

    const decoded = decodeProfileMeta(encoded, "2427030215");
    expect(decoded?.fullName).toBe("Disha Chopra");
    expect(decoded?.onboardingComplete).toBe(true);

    // Wrong user id must be rejected
    expect(decodeProfileMeta(encoded, "9999999999")).toBeNull();

    // Tampered payload/signature must be rejected
    const [p, sig] = encoded.split(".");
    expect(decodeProfileMeta(`${p}x.${sig}`, "2427030215")).toBeNull();

    // Expired token must be rejected
    expect(decodeProfileMeta(encoded, "2427030215", Math.floor(Date.now() / 1000) + 600)).toBeNull();
  });

  it("preserves strict CSP nonce headers on routes", () => {
    const req = new NextRequest("http://127.0.0.1:3100/login");
    const res = proxy(req);
    const csp = res.headers.get("Content-Security-Policy") ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toMatch(/script-src 'self' 'nonce-[^']+'/);
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it("keeps BFF proxy allowlist strict", () => {
    expect(isAllowedProxyPath("/api/dash/student/")).toBe(true);
    expect(isAllowedProxyPath("/api/placement/jobs/")).toBe(true);
    expect(isAllowedProxyPath("/api/biodata/personal/")).toBe(true);
    expect(isAllowedProxyPath("/api/tpo/jobs/")).toBe(true);
    expect(isAllowedProxyPath("/secret-internal/")).toBe(false);
    expect(isAllowedProxyPath("/api/biodata/../accounts/")).toBe(false);
  });

  it("formats Server-Timing header entries", () => {
    expect(
      formatServerTiming([
        { name: "backend", dur: 42.34, desc: "Django upstream" },
        { name: "total", dur: 45.1 },
      ]),
    ).toBe('backend;dur=42.3;desc="Django upstream", total;dur=45.1');
  });
});
