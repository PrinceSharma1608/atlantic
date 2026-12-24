import { cache } from "react";
import { cookies } from "next/headers";
import type {
  AcademicDetails,
  BiodataQualification,
  PersonalDetails,
  ResumeFile,
  User,
} from "@/types/domain";
import { toCamelCase } from "@/lib/api/case-mapper";
import { API_ROUTES } from "@/lib/api/routes";
import { computeProfileCompleteness, deriveOnboardingStep } from "@/lib/biodata/completeness";
import { BFF_JSON_TIMEOUT_MS } from "@/lib/config/constants";
import { capabilities } from "@/lib/config/capabilities";
import { getServerEnv } from "@/lib/config/env";
import { decodeJwtPayload, isJwtExpired, userFromJwtClaims } from "./jwt";

export interface ServerSession {
  token: string;
  completedKeys?: string[];
  user: User;
}

export async function fetchJsonWithToken<T>(
  url: string,
  token: string,
  requestId?: string,
  timeoutMs = BFF_JSON_TIMEOUT_MS,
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
    signal: AbortSignal.timeout(timeoutMs),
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
 * - For student accounts, name, onboarding step & completeness derive directly from `/biodata/*` GET responses.
 */
export async function resolveUserFromToken(
  token: string,
  requestId?: string,
): Promise<{ user: User; completedKeys?: string[]; unauthorized?: boolean }> {
  const claims = decodeJwtPayload(token);
  const jwtUser = claims
    ? userFromJwtClaims(claims)
    : {
        id: "",
        email: "",
        role: "student" as const,
        fullName: "",
        mustChangePassword: false,
        onboardingStep: 0,
        onboardingComplete: false,
      };

  const { backendUrl } = getServerEnv();
  const mustChangePassword = false;
  let fullName = jwtUser.fullName;
  let email = jwtUser.email;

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

  // A failed lookup should not repeatedly redirect returning students to the wizard.
  const unavailable = { user: { ...jwtUser, onboardingComplete: true, onboardingStep: 3 } };
  if (!capabilities.mockModules && capabilities.fileManager) {
    try {
      const { status, data } = await fetchJsonWithToken<{
        completed: number;
        completedKeys?: string[];
        total: number;
        step: number;
        email: string;
        name: string | null;
      }>(backendUrl + API_ROUTES.biodata.progress, token, requestId);
      if (status === 401 || status === 403) return { user: jwtUser, unauthorized: true };
      if (data && data.total > 0) {
        const ready = data.completed * 2 >= data.total;
        return {
          completedKeys: data.completedKeys,
          user: {
            ...jwtUser,
            fullName: data.name ?? fullName,
            email: data.email,
            onboardingComplete: ready,
            onboardingStep: ready ? 3 : data.step,
          },
        };
      }
      if (status !== 404) return unavailable;
    } catch {
      return unavailable;
    }
  }
  // Compatibility with the previous backend and the mock server.
  let onboardingStep = 0;
  let onboardingComplete = false;

  try {
    const [personalRes, academicRes, qualsRes, resumesRes] = await Promise.all([
      fetchJsonWithToken<PersonalDetails>(
        `${backendUrl}${API_ROUTES.biodata.personal}`,
        token,
        requestId,
      ),
      fetchJsonWithToken<AcademicDetails>(
        `${backendUrl}${API_ROUTES.biodata.academic}`,
        token,
        requestId,
      ),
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

    const input = {
      personal: personalRes.data,
      academic: academicRes.data,
      qualifications: qualsRes.data ?? [],
      resumes: resumesRes.data ?? [],
      fileManagerReady: capabilities.fileManager,
    };
    const derived =
      computeProfileCompleteness(input).percent >= 50 ? "complete" : deriveOnboardingStep(input);

    if (derived === "complete") {
      onboardingComplete = true;
      onboardingStep = 3;
    } else {
      onboardingComplete = false;
      onboardingStep = derived;
    }
  } catch {
    return unavailable;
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
export const getSession = cache(async function getSession(): Promise<ServerSession | null> {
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

  return { token, user: resolved.user, completedKeys: resolved.completedKeys };
});
