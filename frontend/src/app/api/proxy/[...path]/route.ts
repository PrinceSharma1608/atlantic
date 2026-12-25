import { NextRequest, NextResponse } from "next/server";
import { getServerEnv } from "@/lib/config/env";
import { isJwtExpired } from "@/lib/auth/jwt";
import { clearProfileMetaCookie } from "@/lib/auth/session-meta";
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
import { applyServerTiming, type ServerTimingEntry } from "@/lib/bff/server-timing";

// Short in-memory cache ONLY for stable, non-personal catalog lookups (degrees, programs).
const PUBLIC_CATALOG_PREFIXES = ["/api/biodata/degrees/", "/api/biodata/programs/"];
const CATALOG_CACHE_TTL_MS = 5 * 60 * 1000;
const catalogCache = new Map<string, { body: string; contentType: string; expiresAt: number }>();

function isPublicCatalogLookup(method: string, targetPath: string): boolean {
  return method === "GET" && PUBLIC_CATALOG_PREFIXES.some((prefix) => targetPath.startsWith(prefix));
}

async function handleProxy(request: NextRequest) {
  const totalStart = performance.now();
  const timings: ServerTimingEntry[] = [];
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

  const isGetOrHead = request.method === "GET" || request.method === "HEAD";
  const allowMultipart = !isGetOrHead && isUploadRoute(targetPath);
  if (!isGetOrHead) {
    const csrfError = validateBffMutation(request, requestId, { allowMultipart });
    if (csrfError) return csrfError;
  }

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

  const targetWithQuery = `${targetPath}${request.nextUrl.search}`;

  // Serve stable non-personal catalog lookups from short in-memory cache when warm.
  if (isPublicCatalogLookup(request.method, targetPath)) {
    const cached = catalogCache.get(targetWithQuery);
    if (cached && cached.expiresAt > Date.now()) {
      const res = new NextResponse(cached.body, {
        status: 200,
        headers: {
          "Content-Type": cached.contentType,
          "Cache-Control": "public, max-age=300, stale-while-revalidate=600",
          "X-Request-Id": requestId,
        },
      });
      timings.push({ name: "total", dur: performance.now() - totalStart, desc: "BFF catalog cache hit" });
      applyServerTiming(res.headers, timings);
      return res;
    }
  }

  const bounded = isGetOrHead
    ? { body: undefined, contentType: null, error: undefined }
    : await readBoundedBody(request, requestId, allowMultipart);
  if (bounded.error) return bounded.error;

  const isMultipart = Boolean(
    allowMultipart && (bounded.contentType ?? "").toLowerCase().includes("multipart/form-data"),
  );

  try {
    const backendStart = performance.now();
    const backendRes = await forwardToBackend({
      request,
      targetPath: targetWithQuery,
      requestId,
      token,
      body: bounded.body,
      contentType: bounded.contentType,
      timeoutMs: getUploadTimeout(isMultipart),
    });
    timings.push({ name: "backend", dur: performance.now() - backendStart, desc: "Django upstream" });

    if (backendRes.status === 401) {
      const parseStart = performance.now();
      const res = await normalizeBackendFailure(backendRes, requestId);
      timings.push({ name: "parse", dur: performance.now() - parseStart, desc: "JSON parse" });
      timings.push({ name: "total", dur: performance.now() - totalStart, desc: "BFF total" });
      applyServerTiming(res.headers, timings);
      clearSessionCookie(request, res);
      return res;
    }

    if (!backendRes.ok) {
      const parseStart = performance.now();
      const res = await normalizeBackendFailure(backendRes, requestId);
      timings.push({ name: "parse", dur: performance.now() - parseStart, desc: "JSON parse" });
      timings.push({ name: "total", dur: performance.now() - totalStart, desc: "BFF total" });
      applyServerTiming(res.headers, timings);
      return res;
    }

    if (backendRes.status === 204) {
      const res = new NextResponse(null, { status: 204 });
      res.headers.set("X-Request-Id", requestId);
      if (!isGetOrHead && targetPath.startsWith("/api/biodata/")) {
        clearProfileMetaCookie(request, res);
      }
      timings.push({ name: "total", dur: performance.now() - totalStart, desc: "BFF total" });
      applyServerTiming(res.headers, timings);
      return res;
    }

    const contentType = backendRes.headers.get("Content-Type") ?? "application/json";

    if (isPublicCatalogLookup(request.method, targetPath)) {
      const text = await backendRes.text();
      if (catalogCache.size < 32) {
        catalogCache.set(targetWithQuery, {
          body: text,
          contentType,
          expiresAt: Date.now() + CATALOG_CACHE_TTL_MS,
        });
      }
      const cacheControl =
        backendRes.headers.get("Cache-Control") ?? "public, max-age=300, stale-while-revalidate=600";
      const res = new NextResponse(text, {
        status: backendRes.status,
        headers: {
          "Content-Type": contentType,
          "Cache-Control": cacheControl,
          "X-Request-Id": requestId,
        },
      });
      timings.push({ name: "total", dur: performance.now() - totalStart, desc: "BFF total" });
      applyServerTiming(res.headers, timings);
      return res;
    }

    // Stream pass-through 2xx responses without double JSON parse/stringify.
    const resHeaders = new Headers();
    resHeaders.set("Content-Type", contentType);
    resHeaders.set("X-Request-Id", requestId);
    const upstreamCacheControl = backendRes.headers.get("Cache-Control");
    if (upstreamCacheControl) {
      resHeaders.set("Cache-Control", upstreamCacheControl);
    }
    const res = new NextResponse(backendRes.body, {
      status: backendRes.status,
      headers: resHeaders,
    });
    if (!isGetOrHead && targetPath.startsWith("/api/biodata/")) {
      clearProfileMetaCookie(request, res);
    }
    timings.push({ name: "total", dur: performance.now() - totalStart, desc: "BFF total" });
    applyServerTiming(res.headers, timings);
    return res;
  } catch (error) {
    const res = handleBackendNetworkError(error, requestId);
    timings.push({ name: "total", dur: performance.now() - totalStart, desc: "BFF total" });
    applyServerTiming(res.headers, timings);
    return res;
  }
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PUT = handleProxy;
export const PATCH = handleProxy;
export const DELETE = handleProxy;
