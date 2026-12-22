import { NextRequest, NextResponse } from "next/server";
import { API_ROUTES } from "@/lib/api/routes";
import { resolveUserFromToken } from "@/lib/auth/session";
import { getServerEnv } from "@/lib/config/env";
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

interface ChangePasswordBackendResponse {
  message?: string;
  token?: string;
  first_login?: boolean;
  password_change_required?: boolean;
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

  let parsed: {
    password_change_token?: string;
    current_password?: string;
    new_password?: string;
  };
  try {
    const rawText =
      typeof bounded.body === "string"
        ? bounded.body
        : bounded.body
          ? new TextDecoder().decode(bounded.body)
          : "";
    parsed = JSON.parse(rawText) as typeof parsed;
  } catch {
    return errorJsonResponse(400, {
      message: "Invalid JSON payload.",
      requestId,
    });
  }

  const isChallengeMode = Boolean(parsed.password_change_token);
  const { sessionCookieName } = getServerEnv();
  const existingToken = request.cookies.get(sessionCookieName)?.value;

  if (!isChallengeMode && !existingToken) {
    return errorJsonResponse(401, {
      message: "Authentication required to change password.",
      code: "unauthorized",
      requestId,
    });
  }

  const payload = isChallengeMode
    ? {
        password_change_token: parsed.password_change_token,
        new_password: parsed.new_password,
      }
    : {
        current_password: parsed.current_password,
        new_password: parsed.new_password,
      };

  try {
    const res = await forwardToBackend({
      request,
      targetPath: API_ROUTES.accounts.changePassword,
      requestId,
      token: isChallengeMode ? undefined : existingToken,
      body: JSON.stringify(payload),
      contentType: "application/json",
    });

    if (!res.ok) {
      return normalizeBackendFailure(res, requestId);
    }

    const data = (await res.json()) as ChangePasswordBackendResponse;

    if (data.role_selection_required && data.role_selection_token) {
      const roleSelectionRes = NextResponse.json(
        {
          message: data.message ?? "Password updated. Select your staff role to continue.",
          role_selection_required: true,
          role_selection_token: data.role_selection_token,
          available_roles: data.available_roles ?? ["TPO", "HOD"],
          expires_in: data.expires_in ?? 600,
          role: data.role ?? "tpo",
        },
        { status: 200 },
      );
      roleSelectionRes.headers.set("X-Request-Id", requestId);
      return roleSelectionRes;
    }

    const newToken = data.token;
    const resolved = newToken ? await resolveUserFromToken(newToken, requestId) : null;

    const response = NextResponse.json(
      {
        message: data.message ?? "Password updated successfully.",
        ...(resolved
          ? {
              user: {
                id: resolved.user.id,
                email: resolved.user.email,
                role: resolved.user.role,
                staff_role: resolved.user.staffRole ?? null,
                full_name: resolved.user.fullName,
                must_change_password: resolved.user.mustChangePassword,
                onboarding_step: resolved.user.onboardingStep,
                onboarding_complete: resolved.user.onboardingComplete,
              },
            }
          : {}),
      },
      { status: 200 },
    );
    response.headers.set("X-Request-Id", requestId);
    if (newToken) {
      setSessionCookie(request, response, newToken);
    }
    return response;
  } catch (error) {
    return handleBackendNetworkError(error, requestId);
  }
}
