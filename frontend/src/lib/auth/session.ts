import { cookies } from "next/headers";
import type { MeResponseDto } from "@/types/api";
import type {
  AcademicDetails,
  BiodataQualification,
  PersonalDetails,
  ResumeFile,
  User,
} from "@/types/domain";
import { toCamelCase } from "@/lib/api/case-mapper";
import { API_ROUTES } from "@/lib/api/routes";
import { deriveOnboardingStep } from "@/lib/biodata/completeness";
import { BFF_JSON_TIMEOUT_MS } from "@/lib/config/constants";
import { capabilities } from "@/lib/config/capabilities";
import { getServerEnv } from "@/lib/config/env";
import { decodeJwtPayload, isJwtExpired, userFromJwtClaims } from "./jwt";

export interface ServerSession {
  token: string;
  user: User;
}

async function fetchJsonWithToken<T>(
  url: string,
  token: string,
  requestId?: string,
): Promise<{ status: number; data: T | null }> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
  };
  if (requestId) headers["X-Request-Id"] = requestId;

  const response = await fetch(url, {
    method: "GET",
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(BFF_JSON_TIMEOUT_MS),
  });
  if (!response.ok) {
    return { status: response.status, data: null };
  }
  const raw = (await response.json().catch(() => null)) as unknown;
  return { status: response.status, data: raw ? toCamelCase<T>(raw) : null };
}

/**
 * Resolve full session `User` from a validated JWT token:
 * - `id` & `role` always derive from JWT claims.
 * - `mustChangePassword` comes from mocked `/accounts/me/` ONLY when `firstLoginForcePassword` capability is active.
 * - For student accounts, onboarding step & completeness derive directly from `/biodata/*` GET responses.
 */
export async function resolveUserFromToken(
  token: string,
  requestId?: string,
): Promise<{ user: User; unauthorized?: boolean }> {
  const claims = decodeJwtPayload(token);
  const jwtUser = claims ? userFromJwtClaims(claims) : {
    id: "",
    email: "",
    role: "student" as const,
    fullName: "",
    mustChangePassword: false,
    onboardingStep: 0,
    onboardingComplete: false,
  };

  const { backendUrl } = getServerEnv();
  let mustChangePassword = false;
  let fullName = jwtUser.fullName;
  let email = jwtUser.email;

  if (capabilities.firstLoginForcePassword) {
    try {
      const response = await fetch(`${backendUrl}${API_ROUTES.accounts.me}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          ...(requestId ? { "X-Request-Id": requestId } : {}),
        },
        cache: "no-store",
        signal: AbortSignal.timeout(BFF_JSON_TIMEOUT_MS),
      });
      if (response.status === 401) {
        return { user: jwtUser, unauthorized: true };
      }
      if (response.ok) {
        const dto = (await response.json()) as MeResponseDto;
        mustChangePassword = dto.must_change_password;
        fullName = dto.full_name ?? fullName;
        email = dto.email ?? email;
      }
    } catch {
      // Fallback to JWT claims if /accounts/me/ is unavailable.
    }
  }

  if (jwtUser.role === "tpo") {
    return {
      user: {
        ...jwtUser,
        email,
        fullName: fullName || "Placement Cell TPO",
        mustChangePassword: false,
        onboardingStep: 3,
        onboardingComplete: true,
      },
    };
  }

  // Derive student name & onboarding step directly from Sprint 02 /biodata/* endpoints.
  let onboardingStep = 0;
  let onboardingComplete = false;

  try {
    const [personalRes, academicRes, qualsRes, resumesRes] = await Promise.all([
      fetchJsonWithToken<PersonalDetails>(`${backendUrl}${API_ROUTES.biodata.personal}`, token, requestId),
      fetchJsonWithToken<AcademicDetails>(`${backendUrl}${API_ROUTES.biodata.academic}`, token, requestId),
      capabilities.fileManager
        ? fetchJsonWithToken<BiodataQualification[]>(
            `${backendUrl}${API_ROUTES.biodata.qualifications}`,
            token,
            requestId,
          )
        : Promise.resolve({ status: 200, data: [] as BiodataQualification[] }),
      capabilities.fileManager
        ? fetchJsonWithToken<ResumeFile[]>(
            `${backendUrl}${API_ROUTES.biodata.resumes}`,
            token,
            requestId,
          )
        : Promise.resolve({ status: 200, data: [] as ResumeFile[] }),
    ]);

    if (personalRes.status === 401 || academicRes.status === 401) {
      return { user: jwtUser, unauthorized: true };
    }

    if (personalRes.data) {
      fullName = personalRes.data.name ?? fullName;
      email = personalRes.data.email || email;
    }

    const derived = deriveOnboardingStep({
      personal: personalRes.data,
      academic: academicRes.data,
      qualifications: qualsRes.data ?? [],
      resumes: resumesRes.data ?? [],
      fileManagerReady: capabilities.fileManager,
    });

    if (derived === "complete") {
      onboardingComplete = true;
      onboardingStep = 3;
    } else {
      onboardingComplete = false;
      onboardingStep = derived;
    }
  } catch {
    // Keep safe defaults if biodata fetch fails transiently.
  }

  return {
    user: {
      ...jwtUser,
      email,
      fullName,
      mustChangePassword,
      onboardingStep,
      onboardingComplete,
    },
  };
}

/** Fetch the authenticated user for Server Components via the `atlantic_session` cookie. */
export async function getSession(): Promise<ServerSession | null> {
  const { sessionCookieName } = getServerEnv();
  const cookieStore = await cookies();
  const token = cookieStore.get(sessionCookieName)?.value;

  if (!token || isJwtExpired(token)) {
    return null;
  }

  const resolved = await resolveUserFromToken(token);
  if (resolved.unauthorized) {
    return null;
  }

  return { token, user: resolved.user };
}
