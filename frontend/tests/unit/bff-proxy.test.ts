import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { isAllowedProxyPath, validateBffMutation } from "@/lib/bff/proxy-utils";

describe("BFF proxy allowlist & CSRF guards", () => {
  it("allows documented & proposed API prefixes", () => {
    expect(isAllowedProxyPath("/api/placement/jobs/")).toBe(true);
    expect(isAllowedProxyPath("/api/tpo/jobs/")).toBe(true);
    expect(isAllowedProxyPath("/jobs/")).toBe(false);
    expect(isAllowedProxyPath("/students/me/dashboard/")).toBe(true);
    expect(isAllowedProxyPath("/api/biodata/personal/")).toBe(true);
    expect(isAllowedProxyPath("/students/me/")).toBe(false);
    expect(isAllowedProxyPath("/api/accounts/me/")).toBe(true);
    expect(isAllowedProxyPath("/admin/imports/academics/")).toBe(true);
  });

  it("blocks disallowed paths and traversal attempts", () => {
    expect(isAllowedProxyPath("/etc/passwd")).toBe(false);
    expect(isAllowedProxyPath("/jobs/../secret")).toBe(false);
    expect(isAllowedProxyPath("/jobs/%2e%2e/secret")).toBe(false);
    expect(isAllowedProxyPath("/internal/debug")).toBe(false);
    expect(isAllowedProxyPath("//evil.com/jobs/")).toBe(false);
  });

  it("rejects cross-origin mutations without matching Origin", () => {
    const badReq = new NextRequest("http://localhost:3000/api/proxy/jobs/1/apply/", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "https://attacker.example",
        "content-type": "application/json",
        "content-length": "12",
      },
    });
    const res = validateBffMutation(badReq, "req-1");
    expect(res?.status).toBe(403);

    const goodReq = new NextRequest("http://localhost:3000/api/proxy/jobs/1/apply/", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "http://localhost:3000",
        "content-type": "application/json",
        "content-length": "12",
      },
    });
    expect(validateBffMutation(goodReq, "req-2")).toBeNull();
  });
});
