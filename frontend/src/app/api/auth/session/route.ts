import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { setProfileMetaCookie } from "@/lib/auth/session-meta";
import { clearSessionCookie, errorJsonResponse, generateRequestId } from "@/lib/bff/proxy-utils";
import { applyServerTiming } from "@/lib/bff/server-timing";

export async function GET(request: NextRequest) {
  const totalStart = performance.now();
  const requestId = generateRequestId();
  const session = await getSession();

  if (!session) {
    const res = errorJsonResponse(401, {
      message: "Your session has expired. Please log in again.",
      code: "unauthenticated",
      requestId,
    });
    clearSessionCookie(request, res);
    applyServerTiming(res.headers, [{ name: "total", dur: performance.now() - totalStart, desc: "Session check" }]);
    return res;
  }

  const response = NextResponse.json({
    user: {
      id: session.user.id,
      email: session.user.email,
      role: session.user.role,
      full_name: session.user.fullName,
      must_change_password: session.user.mustChangePassword,
      onboarding_step: session.user.onboardingStep,
      onboarding_complete: session.user.onboardingComplete,
    },
  });
  response.headers.set("X-Request-Id", requestId);
  if (!session.fromCache && session.user.role === "student") {
    setProfileMetaCookie(request, response, {
      sub: String(session.user.id),
      email: session.user.email,
      fullName: session.user.fullName,
      onboardingStep: session.user.onboardingStep,
      onboardingComplete: session.user.onboardingComplete,
      completedKeys: session.completedKeys,
    });
  }
  const timings = [...(session.timings ?? [])];
  if (!timings.some((t) => t.name === "total")) {
    timings.push({ name: "total", dur: performance.now() - totalStart, desc: "Session total" });
  }
  applyServerTiming(response.headers, timings);
  return response;
}
