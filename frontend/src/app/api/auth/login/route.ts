import { NextRequest, NextResponse } from "next/server";
import { API_ROUTES } from "@/lib/api/routes";
import { resolveUserFromToken } from "@/lib/auth/session";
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

interface LoginBackendResponse {
  token?: string;
  first_login?: boolean;
  password_change_required?: boolean;
  password_change_token?: string;
  role_selection_required?: boolean;
  role_selection_token?: string;
  available_roles?: string[];
  expires_in?: number;
  role?: "student" | "tpo";
  staff_role?: "TPO" | "HoD" | "HOD" | "Admin" | null;
}

export async function POST(request: NextRequest) {
  const requestId = generateRequestId();
  const csrfError = validateBffMutation(request, requestId);
  if (csrfError) return csrfError;

  const bounded = await readBoundedBody(request, requestId, false);
  if (bounded.error) return bounded.error;

  try {
    const loginRes = await forwardToBackend({
      request,
      targetPath: API_ROUTES.accounts.login,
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

    const logonData = (await loginRes.json()) as LoginBackendResponse;

    if (logonData.password_change_required && logonData.password_change_token) {
      const challengeResponse = NextResponse.json(
        {
          password_change_required: true,
          password_change_token: logonData.password_change_token,
          expires_in: logonData.expires_in ?? 600,
          role: logonData.role ?? "student",
        },
        { status: 200 },
      );
      challengeResponse.headers.set("X-Request-Id", requestId);
      return challengeResponse;
    }

    if (logonData.role_selection_required && logonData.role_selection_token) {
      const roleSelectionRes = NextResponse.json(
        {
          password_change_required: false,
          role_selection_required: true,
          role_selection_token: logonData.role_selection_token,
          available_roles: logonData.available_roles ?? ["TPO", "HOD"],
          expires_in: logonData.expires_in ?? 600,
          role: logonData.role ?? "tpo",
        },
        { status: 200 },
      );
      roleSelectionRes.headers.set("X-Request-Id", requestId);
      return roleSelectionRes;
    }

    const token = logonData.token;
    if (!token) {
      return errorJsonResponse(502, {
        message: "Authentication server returned an invalid response.",
        requestId,
      });
    }

    const { user } = await resolveUserFromToken(token, requestId);

    const response = NextResponse.json(
      {
        password_change_required: false,
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
          staff_role: user.staffRole ?? null,
          full_name: user.fullName,
          must_change_password: user.mustChangePassword,
          onboarding_step: user.onboardingStep,
          onboarding_complete: user.onboardingComplete,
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
