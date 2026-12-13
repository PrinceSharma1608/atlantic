import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { clearSessionCookie, errorJsonResponse, generateRequestId } from "@/lib/bff/proxy-utils";

export async function GET(request: NextRequest) {
  const requestId = generateRequestId();
  const session = await getSession();

  if (!session) {
    const res = errorJsonResponse(401, {
      message: "Your session has expired. Please log in again.",
      code: "unauthenticated",
      requestId,
    });
    clearSessionCookie(request, res);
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
  return response;
}
