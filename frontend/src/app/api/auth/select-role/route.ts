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

interface SelectRoleBackendResponse {
  token?: string;
  role?: "tpo";
  staff_role?: "TPO" | "HoD" | "HOD" | "Admin";
  role_selection_required?: boolean;
}

export async function POST(request: NextRequest) {
  const requestId = generateRequestId();
  const csrfError = validateBffMutation(request, requestId);
  if (csrfError) return csrfError;

  const bounded = await readBoundedBody(request, requestId, false);
  if (bounded.error) return bounded.error;

  try {
    const res = await forwardToBackend({
      request,
      targetPath: API_ROUTES.accounts.selectRole,
      requestId,
      body: bounded.body,
      contentType: "application/json",
    });

    if (!res.ok) {
      return normalizeBackendFailure(res, requestId);
    }

    const data = (await res.json()) as SelectRoleBackendResponse;
    const token = data.token;
    if (!token) {
      return errorJsonResponse(502, {
        message: "Authentication server returned an invalid role selection response.",
        requestId,
      });
    }

    const { user } = await resolveUserFromToken(token, requestId);
    const response = NextResponse.json(
      {
        role_selection_required: false,
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
          staff_role: data.staff_role ?? user.staffRole ?? null,
          full_name: user.fullName,
          must_change_password: false,
          onboarding_step: 3,
          onboarding_complete: true,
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
