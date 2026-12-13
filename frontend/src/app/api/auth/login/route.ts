import { NextRequest, NextResponse } from "next/server";
import type { LogonResponseDto, MeResponseDto } from "@/types/api";
import { BFF_JSON_TIMEOUT_MS } from "@/lib/config/constants";
import { getServerEnv } from "@/lib/config/env";
import { decodeJwtPayload, userFromJwtClaims } from "@/lib/auth/jwt";
import {
  errorJsonResponse,
  forwardToBackend,
  generateRequestId,
  handleBackendNetworkError,
  normalizeBackendFailure,
  readBoundedBody,
  setSessionCookie,
  validateBffMutation,
} from "@/lib/bff/proxy-utils";

export async function POST(request: NextRequest) {
  const requestId = generateRequestId();
  const csrfError = validateBffMutation(request, requestId);
  if (csrfError) return csrfError;

  const bounded = await readBoundedBody(request, requestId, false);
  if (bounded.error) return bounded.error;

  try {
    const loginRes = await forwardToBackend({
      request,
      targetPath: "/accounts/logon/",
      requestId,
      body: bounded.body,
      contentType: "application/json",
    });

    if (!loginRes.ok) {
      if (loginRes.status === 400 || loginRes.status === 401) {
        return errorJsonResponse(401, {
          message: "Invalid email or password",
          code: "invalid_credentials",
          requestId,
        });
      }
      return normalizeBackendFailure(loginRes, requestId);
    }

    const logonData = (await loginRes.json()) as LogonResponseDto;
    const token = logonData.token;
    if (!token) {
      return errorJsonResponse(502, {
        message: "Authentication server returned an invalid response.",
        requestId,
      });
    }

    const claims = decodeJwtPayload(token);
    const jwtUser = claims ? userFromJwtClaims(claims) : null;

    // Fetch /accounts/me/ solely for full_name and onboarding flags; role & user_id come from JWT.
    const { backendUrl } = getServerEnv();
    let meDto: MeResponseDto | null = null;

    try {
      const meRes = await fetch(`${backendUrl}/accounts/me/`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "X-Request-Id": requestId,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(BFF_JSON_TIMEOUT_MS),
      });
      if (meRes.ok) {
        meDto = (await meRes.json()) as MeResponseDto;
      }
    } catch {
      // Fallback to JWT defaults below
    }

    const response = NextResponse.json(
      {
        user: {
          id: jwtUser?.id ?? "",
          email: meDto?.email ?? jwtUser?.email ?? "",
          role: jwtUser?.role ?? "student",
          full_name: meDto?.full_name ?? jwtUser?.fullName ?? "",
          must_change_password: meDto?.must_change_password ?? jwtUser?.mustChangePassword ?? false,
          onboarding_step: meDto?.onboarding_step ?? jwtUser?.onboardingStep ?? 0,
          onboarding_complete: meDto?.onboarding_complete ?? jwtUser?.onboardingComplete ?? false,
        },
      },
      { status: 200 },
    );
    response.headers.set("X-Request-Id", requestId);
    setSessionCookie(request, response, token);
    return response;
  } catch (error) {
    return handleBackendNetworkError(error, requestId);
  }
}
