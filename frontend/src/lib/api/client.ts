import { toCamelCase, toSnakeCase } from "./case-mapper";
import { ApiError, normalizeErrorPayload } from "./errors";

export interface ApiFetchOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined | null>;
  headers?: Record<string, string>;
  idempotencyKey?: string;
  signal?: AbortSignal;
  /** Skip automatic camelCase response mapping when raw envelope is needed. */
  raw?: boolean;
}

type UnauthorizedListener = () => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();

/** Subscribe to 401 session-expiry events emitted by `apiFetch`. */
export function onUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function buildUrl(
  basePrefix: string,
  path: string,
  params?: ApiFetchOptions["params"],
): string {
  const cleanPath = (path.startsWith("/") ? path : `/${path}`).replace(/\/+$/, "");
  const url = new URL(`${basePrefix}${cleanPath}`, "http://localhost");
  if (params) {
    for (const [key, val] of Object.entries(params)) {
      if (val !== undefined && val !== null && val !== "") {
        url.searchParams.set(key, String(val));
      }
    }
  }
  return `${url.pathname}${url.search}`;
}

async function performRequest<T>(
  basePrefix: string,
  path: string,
  opts: ApiFetchOptions = {},
  emitUnauthorized = true,
): Promise<T> {
  const { method = "GET", body, params, headers = {}, idempotencyKey, signal, raw } = opts;
  const target = buildUrl(basePrefix, path, params);

  const reqHeaders = new Headers(headers);
  reqHeaders.set("Accept", "application/json");
  if (idempotencyKey) {
    reqHeaders.set("Idempotency-Key", idempotencyKey);
  }

  let requestBody: BodyInit | undefined;
  if (body !== undefined && body !== null) {
    if (typeof FormData !== "undefined" && body instanceof FormData) {
      requestBody = body;
    } else {
      reqHeaders.set("Content-Type", "application/json");
      requestBody = JSON.stringify(toSnakeCase(body));
    }
  }

  const response = await fetch(target, {
    method,
    headers: reqHeaders,
    body: requestBody,
    signal,
    credentials: "same-origin",
  });

  const retryAfterHeader = response.headers.get("Retry-After");
  const retryAfterSeconds = retryAfterHeader ? Number.parseInt(retryAfterHeader, 10) : undefined;

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("Content-Type") ?? "";
  const isJson = contentType.includes("application/json");
  const payload: unknown = isJson ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    if (response.status === 401 && emitUnauthorized) {
      for (const listener of unauthorizedListeners) {
        listener();
      }
    }

    const normalized = normalizeErrorPayload(response.status, payload);
    const requestId =
      typeof payload === "object" &&
      payload !== null &&
      "requestId" in payload &&
      typeof (payload as { requestId?: unknown }).requestId === "string"
        ? (payload as { requestId: string }).requestId
        : (response.headers.get("X-Request-Id") ?? undefined);

    throw new ApiError({
      status: response.status,
      message: normalized.message,
      code: normalized.code,
      fields: normalized.fields,
      reasons: normalized.reasons,
      invalidRegNos: normalized.invalidRegNos,
      requestId,
      retryAfterSeconds: Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined,
    });
  }

  return raw ? (payload as T) : toCamelCase<T>(payload);
}

/** Call a proxied domain endpoint via the Next.js BFF (`/api/proxy/*`). */
export function apiFetch<T>(path: string, opts?: ApiFetchOptions): Promise<T> {
  return performRequest<T>("/api/proxy", path, opts, true);
}

/** Call a BFF auth endpoint (`/api/auth/*`) directly. */
export function authFetch<T>(path: string, opts?: ApiFetchOptions): Promise<T> {
  return performRequest<T>("/api/auth", path, opts, false);
}
