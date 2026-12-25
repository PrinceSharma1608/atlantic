import { NextRequest, NextResponse } from "next/server";
import type { ApiErrorEnvelope } from "@/types/api";
import {
  ALLOWED_PROXY_PREFIXES,
  BFF_JSON_TIMEOUT_MS,
  BFF_UPLOAD_TIMEOUT_MS,
  MAX_IMPORT_BYTES,
  MAX_JSON_BODY_BYTES,
  MAX_RESUME_BYTES,
} from "@/lib/config/constants";
import { getServerEnv } from "@/lib/config/env";
import { getCookieMaxAgeFromJwt } from "@/lib/auth/jwt";
import { getSafeErrorMessage } from "@/lib/api/errors";

const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const ALLOWED_HTTP_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);
const UPLOAD_PATH_PREFIXES = [
  "/api/files",
  "/api/biodata/resumes/upload",
  "/files",
  "/admin/imports/academics",
];

export function generateRequestId(): string {
  return crypto.randomUUID().slice(0, 12);
}

/** Determine whether the request arrived over HTTPS (directly or via reverse proxy). */
export function isSecureRequest(request: NextRequest): boolean {
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0]?.trim() === "https";
  }
  return request.nextUrl.protocol === "https:";
}

export function setSessionCookie(
  request: NextRequest,
  response: NextResponse,
  token: string,
): void {
  const { sessionCookieName } = getServerEnv();
  response.cookies.set({
    name: sessionCookieName,
    value: token,
    httpOnly: true,
    secure: isSecureRequest(request),
    sameSite: "lax",
    path: "/",
    maxAge: getCookieMaxAgeFromJwt(token),
  });
}

export function clearSessionCookie(request: NextRequest, response: NextResponse): void {
  const { sessionCookieName } = getServerEnv();
  const secure = isSecureRequest(request);
  response.cookies.set({
    name: sessionCookieName,
    value: "",
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  response.cookies.set({
    name: "atlantic_profile_meta",
    value: "",
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

/** Validate that a target proxy path is safe and starts with an allowlisted prefix. */
export function isAllowedProxyPath(rawPath: string): boolean {
  if (!rawPath || !rawPath.startsWith("/")) return false;
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return false;
  }
  if (
    decoded.includes("..") ||
    decoded.includes("\\") ||
    decoded.includes("//") ||
    /[\x00-\x1f\x7f]/.test(decoded)
  ) {
    return false;
  }
  const normalized = decoded.endsWith("/") ? decoded : `${decoded}/`;
  return ALLOWED_PROXY_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

function getExpectedOrigin(request: NextRequest): string {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (host) {
    const proto = isSecureRequest(request) ? "https" : "http";
    return `${proto}://${host}`;
  }
  return request.nextUrl.origin;
}

/** Enforce same-origin + Content-Type checks on state-changing BFF requests. */
export function validateBffMutation(
  request: NextRequest,
  requestId: string,
  options: { allowMultipart?: boolean } = {},
): NextResponse | null {
  if (!ALLOWED_HTTP_METHODS.has(request.method)) {
    return errorJsonResponse(405, { message: "Method not allowed", requestId });
  }
  if (!MUTATION_METHODS.has(request.method)) {
    return null;
  }

  const origin = request.headers.get("origin");
  const expectedOrigin = getExpectedOrigin(request);
  if (!origin || origin !== expectedOrigin) {
    return errorJsonResponse(403, {
      message: "Cross-origin mutation rejected",
      code: "csrf_origin_mismatch",
      requestId,
    });
  }

  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  const hasContentLength = Number(request.headers.get("content-length") ?? "0") > 0;
  const isJson = contentType.includes("application/json");
  const isMultipart = Boolean(options.allowMultipart) && contentType.includes("multipart/form-data");

  if (hasContentLength && !isJson && !isMultipart) {
    return errorJsonResponse(415, {
      message: "Unsupported Content-Type",
      code: "unsupported_media_type",
      requestId,
    });
  }

  return null;
}

export function isUploadRoute(path: string): boolean {
  return UPLOAD_PATH_PREFIXES.some((prefix) => path.startsWith(prefix)) || path.includes("/import");
}

/** Read and enforce request body size limits before forwarding to backend. */
export async function readBoundedBody(
  request: NextRequest,
  requestId: string,
  allowMultipart: boolean,
): Promise<{ body: ArrayBuffer | string | undefined; contentType: string | null; error?: NextResponse }> {
  if (!MUTATION_METHODS.has(request.method)) {
    return { body: undefined, contentType: null };
  }

  const contentType = request.headers.get("content-type");
  const isMultipart = allowMultipart && (contentType ?? "").toLowerCase().includes("multipart/form-data");
  const isFiveMibUpload =
    request.nextUrl.pathname.includes("/admin/imports") ||
    request.nextUrl.pathname.includes("/api/files") ||
    request.nextUrl.pathname.includes("/resumes/upload") ||
    request.nextUrl.pathname.includes("/import");
  const maxBytes = isMultipart
    ? (isFiveMibUpload ? MAX_IMPORT_BYTES : MAX_RESUME_BYTES) + 64 * 1024
    : MAX_JSON_BODY_BYTES;

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > maxBytes) {
    return {
      body: undefined,
      contentType,
      error: errorJsonResponse(413, { message: "Request payload too large", requestId }),
    };
  }

  const buffer = await request.arrayBuffer();
  if (buffer.byteLength > maxBytes) {
    return {
      body: undefined,
      contentType,
      error: errorJsonResponse(413, { message: "Request payload too large", requestId }),
    };
  }

  if (buffer.byteLength === 0) {
    return { body: undefined, contentType };
  }

  return { body: buffer, contentType };
}

export function errorJsonResponse(
  status: number,
  envelope: ApiErrorEnvelope,
  extraHeaders?: Record<string, string>,
): NextResponse {
  const response = NextResponse.json(envelope, { status });
  response.headers.set("X-Request-Id", envelope.requestId);
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      response.headers.set(k, v);
    }
  }
  return response;
}

/** Forward a server-to-server request to Django with timeout and error normalization. */
export async function forwardToBackend(params: {
  request: NextRequest;
  targetPath: string;
  requestId: string;
  token?: string;
  body?: ArrayBuffer | string;
  contentType?: string | null;
  timeoutMs?: number;
}): Promise<Response> {
  const { backendUrl } = getServerEnv();
  const {
    request,
    targetPath,
    requestId,
    token,
    body,
    contentType,
    timeoutMs = BFF_JSON_TIMEOUT_MS,
  } = params;

  const headers = new Headers();
  headers.set("Accept", "application/json");
  headers.set("Accept-Encoding", "gzip, deflate, br");
  headers.set("Connection", "keep-alive");
  headers.set("X-Request-Id", requestId);

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (contentType) {
    headers.set("Content-Type", contentType);
  }
  const idempotencyKey = request.headers.get("idempotency-key");
  if (idempotencyKey) {
    headers.set("Idempotency-Key", idempotencyKey);
  }

  const url = `${backendUrl}${targetPath}`;
  return fetch(url, {
    method: request.method,
    headers,
    body,
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
}

export async function normalizeBackendFailure(
  backendRes: Response,
  requestId: string,
): Promise<NextResponse> {
  const payload: unknown = await backendRes.json().catch(() => null);
  const retryAfter = backendRes.headers.get("Retry-After");
  const extraHeaders = retryAfter ? { "Retry-After": retryAfter } : undefined;

  if (backendRes.status >= 500 || payload === null) {
    return errorJsonResponse(
      backendRes.status,
      {
        message: getSafeErrorMessage(backendRes.status),
        requestId,
      },
      extraHeaders,
    );
  }

  // Pass 4xx backend error bodies ({detail}, {message}, {reasons}, {invalid_reg_nos}, field dicts, arrays) through untouched.
  const response = NextResponse.json(payload, { status: backendRes.status });
  response.headers.set("X-Request-Id", requestId);
  if (retryAfter) {
    response.headers.set("Retry-After", retryAfter);
  }
  return response;
}

export function handleBackendNetworkError(error: unknown, requestId: string): NextResponse {
  const isTimeout =
    error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
  const status = isTimeout ? 504 : 502;
  return errorJsonResponse(status, {
    message: getSafeErrorMessage(status),
    code: isTimeout ? "gateway_timeout" : "bad_gateway",
    requestId,
  });
}

export function getUploadTimeout(isMultipart: boolean): number {
  return isMultipart ? BFF_UPLOAD_TIMEOUT_MS : BFF_JSON_TIMEOUT_MS;
}
