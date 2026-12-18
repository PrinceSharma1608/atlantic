import { NextRequest, NextResponse } from "next/server";
import { getServerEnv } from "@/lib/config/env";
import { BFF_JSON_TIMEOUT_MS } from "@/lib/config/constants";
import {
  clearSessionCookie,
  generateRequestId,
  validateBffMutation,
} from "@/lib/bff/proxy-utils";

export async function POST(request: NextRequest) {
  const requestId = generateRequestId();
  const csrfError = validateBffMutation(request, requestId);
  if (csrfError) return csrfError;

  const { backendUrl, sessionCookieName } = getServerEnv();
  const token = request.cookies.get(sessionCookieName)?.value;

  if (token) {
    try {
      await fetch(`${backendUrl}/api/accounts/logout/`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "X-Request-Id": requestId,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(BFF_JSON_TIMEOUT_MS),
      });
    } catch {
      // Cookie clearing on the BFF is authoritative even if backend logout is optional.
    }
  }

  const response = NextResponse.json({ ok: true }, { status: 200 });
  response.headers.set("X-Request-Id", requestId);
  clearSessionCookie(request, response);
  return response;
}
