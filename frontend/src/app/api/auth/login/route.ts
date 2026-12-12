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
      if (loginRes.status === 401) {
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

    // Fetch /accounts/me/ or derive fallback user from JWT claims until backend ships /me/
    const { backendUrl } = getServerEnv();
    let userPayload: MeResponseDto | null = null;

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
        userPayload = (await meRes.json()) as MeResponseDto;
      }
    } catch {
      // Fallback to JWT claims below
    }

    const claims = decodeJwtPayload(token);
    const fallbackUser = claims ? userFromJwtClaims(claims) : null;
    const responseBody = userPayload
      ? { user: userPayload }
      : {
          user: {
            id: fallbackUser?.id ?? 0,
            email: fallbackUser?.email ?? "",
            role: fallbackUser?.role ?? "student",
            full_name: fallbackUser?.fullName ?? "Student",
            must_change_password: fallbackUser?.mustChangePassword ?? false,
            onboarding_step: fallbackUser?.onboardingStep ?? 0,
            onboarding_complete: fallbackUser?.onboardingComplete ?? false,
          },
        };

    const response = NextResponse.json(responseBody, { status: 200 });
    response.headers.set("X-Request-Id", requestId);
    setSessionCookie(request, response, token);
    return response;
  } catch (error) {
    return handleBackendNetworkError(error, requestId);
  }
}
