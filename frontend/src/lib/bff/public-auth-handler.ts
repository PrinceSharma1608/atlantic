import { NextRequest, NextResponse } from "next/server";
import {
  forwardToBackend,
  generateRequestId,
  handleBackendNetworkError,
  normalizeBackendFailure,
  readBoundedBody,
  validateBffMutation,
} from "@/lib/bff/proxy-utils";

export async function forwardPublicAuthPost(request: NextRequest, backendPath: string) {
  const requestId = generateRequestId();
  const csrfError = validateBffMutation(request, requestId);
  if (csrfError) return csrfError;

  const bounded = await readBoundedBody(request, requestId, false);
  if (bounded.error) return bounded.error;

  try {
    const backendRes = await forwardToBackend({
      request,
      targetPath: backendPath,
      requestId,
      body: bounded.body,
      contentType: "application/json",
    });

    if (!backendRes.ok) {
      return normalizeBackendFailure(backendRes, requestId);
    }

    const data: unknown = await backendRes.json().catch(() => ({ message: "OK" }));
    const response = NextResponse.json(data, { status: backendRes.status });
    response.headers.set("X-Request-Id", requestId);
    return response;
  } catch (error) {
    return handleBackendNetworkError(error, requestId);
  }
}
