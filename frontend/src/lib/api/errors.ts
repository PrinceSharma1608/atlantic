export interface ApiErrorOptions {
  status: number;
  message: string;
  code?: string;
  fields?: Record<string, string[]>;
  requestId?: string;
  retryAfterSeconds?: number;
}

/** Typed error thrown by `apiFetch` and `authFetch` with normalized BFF metadata. */
export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly fields?: Record<string, string[]>;
  readonly requestId?: string;
  readonly retryAfterSeconds?: number;

  constructor(options: ApiErrorOptions) {
    super(options.message);
    this.name = "ApiError";
    this.status = options.status;
    this.code = options.code;
    this.fields = options.fields;
    this.requestId = options.requestId;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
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
