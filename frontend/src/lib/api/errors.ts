export interface ApiErrorOptions {
  status: number;
  message: string;
  code?: string;
  fields?: Record<string, string[]>;
  reasons?: string[];
  invalidRegNos?: string[];
  requestId?: string;
  retryAfterSeconds?: number;
}

/** Typed error thrown by `apiFetch` and `authFetch` with normalized BFF metadata. */
export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly fields?: Record<string, string[]>;
  readonly reasons?: string[];
  readonly invalidRegNos?: string[];
  readonly requestId?: string;
  readonly retryAfterSeconds?: number;

  constructor(options: ApiErrorOptions) {
    super(options.message);
    this.name = "ApiError";
    this.status = options.status;
    this.code = options.code;
    this.fields = options.fields;
    this.reasons = options.reasons;
    this.invalidRegNos = options.invalidRegNos;
    this.requestId = options.requestId;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

function snakeToCamelKey(key: string): string {
  return key.replace(/_([a-z0-9])/g, (_, char: string) => char.toUpperCase());
}

/** Map HTTP status codes to safe user-facing fallback messages. */
export function getSafeErrorMessage(status: number, serverMessage?: string): string {
  if (status >= 500) {
    if (status === 503) {
      return serverMessage || "Service temporarily unavailable. Please try again.";
    }
    if (status === 504) {
      return "The server took too long to respond. Please try again.";
    }
    return "Something went wrong on our end. Please try again.";
  }

  if (status === 401) return serverMessage || "Your session has expired. Please log in again.";
  if (status === 403) return serverMessage || "You do not have permission to perform this action.";
  if (status === 404) return serverMessage || "The requested resource was not found.";
  if (status === 429) return serverMessage || "Too many attempts. Please wait before trying again.";

  return serverMessage || "Request could not be completed.";
}

export interface NormalizedErrorResult {
  message: string;
  code?: string;
  fields?: Record<string, string[]>;
  reasons?: string[];
  invalidRegNos?: string[];
}

const SENSITIVE_LOG_KEYS = new Set([
  "aadhaar_no",
  "aadhaarNo",
  "pan_no",
  "panNo",
  "password",
  "new_password",
  "newPassword",
  "current_password",
  "currentPassword",
  "token",
  "otp",
]);

/** Redact Aadhaar/PAN and credential keys recursively before telemetry or logging. */
export function scrubSensitiveData(input: unknown): unknown {
  if (Array.isArray(input)) {
    return input.map((item) => scrubSensitiveData(item));
  }
  if (typeof input === "object" && input !== null) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input)) {
      out[k] = SENSITIVE_LOG_KEYS.has(k) ? "[REDACTED]" : scrubSensitiveData(v);
    }
    return out;
  }
  return input;
}

/**
 * Normalize all backend/DRF failure shapes into `{ message, code?, fields? }`:
 * 1. `{"phone_no": "Invalid format"}` (string value per field key)
 * 2. `{"field": ["msg1", "msg2"]}` (array value per field key)
 * 3. `["Expected a JSON object"]` (top-level list of strings)
 * 4. `{"detail": "..."}` (403/404 DRF detail)
 * 5. `{"message": "...", "code?": "...", "fields?": {...}}` (accounts & pre-normalized envelopes)
 */
export function normalizeErrorPayload(status: number, payload: unknown): NormalizedErrorResult {
  if (status >= 500) {
    const serverMsg =
      typeof payload === "object" &&
      payload !== null &&
      "message" in payload &&
      typeof (payload as { message?: unknown }).message === "string"
        ? (payload as { message: string }).message
        : undefined;
    return {
      message: getSafeErrorMessage(status, status === 503 ? serverMsg : undefined),
    };
  }

  // Shape 3: ["Expected a JSON object"]
  if (Array.isArray(payload)) {
    const messages = payload.filter((item): item is string => typeof item === "string");
    return {
      message: getSafeErrorMessage(status, messages[0]),
    };
  }

  if (typeof payload !== "object" || payload === null) {
    return { message: getSafeErrorMessage(status) };
  }

  const record = payload as Record<string, unknown>;
  const code = typeof record.code === "string" ? record.code : undefined;
  const reasons = Array.isArray(record.reasons)
    ? record.reasons.filter((item): item is string => typeof item === "string")
    : undefined;
  const rawInvalid = Array.isArray(record.invalid_reg_nos)
    ? record.invalid_reg_nos
    : Array.isArray(record.invalidRegNos)
      ? record.invalidRegNos
      : undefined;
  const invalidRegNos = rawInvalid
    ? rawInvalid.filter((item): item is string => typeof item === "string")
    : undefined;

  // Shape 5 with explicit envelope `{ message, code?, fields?, reasons?, invalid_reg_nos? }`
  if (
    typeof record.message === "string" ||
    record.fields !== undefined ||
    reasons !== undefined ||
    invalidRegNos !== undefined
  ) {
    const rawFields =
      typeof record.fields === "object" && record.fields !== null && !Array.isArray(record.fields)
        ? (record.fields as Record<string, unknown>)
        : undefined;
    const fields = normalizeFieldRecord(rawFields);
    return {
      message: getSafeErrorMessage(
        status,
        typeof record.message === "string" ? record.message : undefined,
      ),
      code,
      fields,
      reasons: reasons && reasons.length > 0 ? reasons : undefined,
      invalidRegNos: invalidRegNos && invalidRegNos.length > 0 ? invalidRegNos : undefined,
    };
  }

  // Shape 4: `{ detail: "..." }`
  if (typeof record.detail === "string") {
    return {
      message: getSafeErrorMessage(status, record.detail),
      code,
    };
  }

  // Shape 1 (`{ phone_no: "Invalid format" }`) and Shape 2 (`{ field: ["msg"] }`)
  const fields = normalizeFieldRecord(record);
  const firstFieldMsg = fields ? Object.values(fields).flat()[0] : undefined;
  return {
    message: getSafeErrorMessage(status, firstFieldMsg),
    code,
    fields,
  };
}

function normalizeFieldRecord(
  record: Record<string, unknown> | undefined,
): Record<string, string[]> | undefined {
  if (!record) return undefined;
  const out: Record<string, string[]> = {};
  let hasEntries = false;

  for (const [rawKey, rawVal] of Object.entries(record)) {
    if (
      rawKey === "code" ||
      rawKey === "message" ||
      rawKey === "detail" ||
      rawKey === "requestId" ||
      rawKey === "reasons" ||
      rawKey === "invalid_reg_nos" ||
      rawKey === "invalidRegNos"
    ) {
      continue;
    }
    const camelKey = snakeToCamelKey(rawKey);
    if (typeof rawVal === "string" && rawVal.trim()) {
      out[camelKey] = [rawVal];
      hasEntries = true;
    } else if (Array.isArray(rawVal)) {
      const msgs = rawVal.filter((m): m is string => typeof m === "string" && m.trim().length > 0);
      if (msgs.length > 0) {
        out[camelKey] = msgs;
        hasEntries = true;
      }
    }
  }

  return hasEntries ? out : undefined;
}
