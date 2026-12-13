import { NextRequest, NextResponse } from "next/server";
import { getServerEnv } from "@/lib/config/env";
import { isJwtExpired } from "@/lib/auth/jwt";
import {
  clearSessionCookie,
  errorJsonResponse,
  forwardToBackend,
  generateRequestId,
  getUploadTimeout,
  handleBackendNetworkError,
  isAllowedProxyPath,
  isUploadRoute,
  normalizeBackendFailure,
  readBoundedBody,
  validateBffMutation,
} from "@/lib/bff/proxy-utils";

async function handleProxy(request: NextRequest) {
  const requestId = generateRequestId();
  const rawTargetPath = request.nextUrl.pathname.replace(/^\/api\/proxy/, "") || "/";

  if (!isAllowedProxyPath(rawTargetPath)) {
    return errorJsonResponse(404, {
      message: "Endpoint not found",
      code: "not_found",
      requestId,
    });
  }

  // Django REST routes expect trailing slashes while Next.js strips them on /api/proxy/*.
  const targetPath = rawTargetPath.endsWith("/") ? rawTargetPath : `${rawTargetPath}/`;

  const allowMultipart = isUploadRoute(targetPath);
  const csrfError = validateBffMutation(request, requestId, { allowMultipart });
  if (csrfError) return csrfError;

  const { sessionCookieName } = getServerEnv();
  const token = request.cookies.get(sessionCookieName)?.value;

  if (!token || isJwtExpired(token)) {
    const res = errorJsonResponse(401, {
      message: "Your session has expired. Please log in again.",
      code: "unauthenticated",
      requestId,
    });
    clearSessionCookie(request, res);
    return res;
  }

  const bounded = await readBoundedBody(request, requestId, allowMultipart);
  if (bounded.error) return bounded.error;

  const isMultipart = Boolean(
    allowMultipart && (bounded.contentType ?? "").toLowerCase().includes("multipart/form-data"),
  );
  const targetWithQuery = `${targetPath}${request.nextUrl.search}`;

  try {
    const backendRes = await forwardToBackend({
      request,
      targetPath: targetWithQuery,
      requestId,
      token,
      body: bounded.body,
      contentType: bounded.contentType,
      timeoutMs: getUploadTimeout(isMultipart),
    });

    if (backendRes.status === 401) {
      const res = await normalizeBackendFailure(backendRes, requestId);
      clearSessionCookie(request, res);
      return res;
    }

    if (!backendRes.ok) {
      return normalizeBackendFailure(backendRes, requestId);
    }

    if (backendRes.status === 204) {
      const res = new NextResponse(null, { status: 204 });
      res.headers.set("X-Request-Id", requestId);
      return res;
    }

    const payload: unknown = await backendRes.json().catch(() => null);
    const res = NextResponse.json(payload, { status: backendRes.status });
    res.headers.set("X-Request-Id", requestId);
    return res;
  } catch (error) {
    return handleBackendNetworkError(error, requestId);
  }
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PUT = handleProxy;
export const PATCH = handleProxy;
export const DELETE = handleProxy;
