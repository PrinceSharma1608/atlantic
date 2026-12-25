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
import { decodeProfileMeta, PROFILE_META_COOKIE_NAME } from "./session-meta";
import type { ServerTimingEntry } from "@/lib/bff/server-timing";

export interface ServerSession {
  token: string;
  completedKeys?: string[];
  user: User;
  fromCache?: boolean;
  timings?: ServerTimingEntry[];
}

export async function fetchJsonWithToken<T>(
  url: string,
  token: string,
  requestId?: string,
  timeoutMs = BFF_JSON_TIMEOUT_MS,
): Promise<{ status: number; data: T | null; backendMs: number; parseMs: number }> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
  };
  if (requestId) headers["X-Request-Id"] = requestId;

  const backendStart = performance.now();
  const response = await fetch(url, {
    method: "GET",
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  const backendMs = performance.now() - backendStart;
  if (!response.ok) {
    return { status: response.status, data: null, backendMs, parseMs: 0 };
  }
  const parseStart = performance.now();
  const raw = (await response.json().catch(() => null)) as unknown;
  const data = raw ? toCamelCase<T>(raw) : null;
  const parseMs = performance.now() - parseStart;
  return { status: response.status, data, backendMs, parseMs };
}

/**
 * Resolve full session `User` from a validated JWT token:
 * - `id` & `role` always derive from JWT claims.
 * - For student accounts, name, onboarding step & completeness derive directly from `/biodata/*` GET responses.
 */
export async function resolveUserFromToken(
  token: string,
  requestId?: string,
): Promise<{ user: User; completedKeys?: string[]; unauthorized?: boolean; timings: ServerTimingEntry[] }> {
  const totalStart = performance.now();
  const timings: ServerTimingEntry[] = [];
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
    timings.push({ name: "total", dur: performance.now() - totalStart, desc: "Session resolve" });
    return {
      user: {
        ...jwtUser,
        email,
        fullName: fullName || "Placement Cell TPO",
        mustChangePassword: false,
        onboardingStep: 3,
        onboardingComplete: true,
      },
      timings,
    };
  }

  // A failed lookup should not repeatedly redirect returning students to the wizard.
  const unavailable = { user: { ...jwtUser, onboardingComplete: true, onboardingStep: 3 }, timings };
  if (!capabilities.mockModules && capabilities.fileManager) {
    try {
      const { status, data, backendMs, parseMs } = await fetchJsonWithToken<{
        completed: number;
        completedKeys?: string[];
        total: number;
        step: number;
        email: string;
        name: string | null;
      }>(backendUrl + API_ROUTES.biodata.progress, token, requestId);
      timings.push(
        { name: "backend", dur: backendMs, desc: "Django progress" },
        { name: "parse", dur: parseMs, desc: "JSON parse" },
      );
      if (status === 401 || status === 403) {
        timings.push({ name: "total", dur: performance.now() - totalStart, desc: "Session resolve" });
        return { user: jwtUser, unauthorized: true, timings };
      }
      if (data && data.total > 0) {
        const ready = data.completed * 2 >= data.total;
        timings.push({ name: "total", dur: performance.now() - totalStart, desc: "Session resolve" });
        return {
          completedKeys: data.completedKeys,
          user: {
            ...jwtUser,
            fullName: data.name ?? fullName,
            email: data.email,
            onboardingComplete: ready,
            onboardingStep: ready ? 3 : data.step,
          },
          timings,
        };
      }
      if (status !== 404) {
        timings.push({ name: "total", dur: performance.now() - totalStart, desc: "Session resolve" });
        return unavailable;
      }
    } catch {
      timings.push({ name: "total", dur: performance.now() - totalStart, desc: "Session resolve" });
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

    const backendMax = Math.max(
      personalRes.backendMs,
      academicRes.backendMs,
      "backendMs" in qualsRes ? qualsRes.backendMs : 0,
      "backendMs" in resumesRes ? resumesRes.backendMs : 0,
    );
    const parseTotal =
      personalRes.parseMs +
      academicRes.parseMs +
      ("parseMs" in qualsRes ? qualsRes.parseMs : 0) +
      ("parseMs" in resumesRes ? resumesRes.parseMs : 0);
    timings.push(
      { name: "backend", dur: backendMax, desc: "Django biodata" },
      { name: "parse", dur: parseTotal, desc: "JSON parse" },
    );

    if (personalRes.status === 401 || academicRes.status === 401) {
      timings.push({ name: "total", dur: performance.now() - totalStart, desc: "Session resolve" });
      return { user: jwtUser, unauthorized: true, timings };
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
    timings.push({ name: "total", dur: performance.now() - totalStart, desc: "Session resolve" });
    return unavailable;
  }

  timings.push({ name: "total", dur: performance.now() - totalStart, desc: "Session resolve" });
  return {
    user: {
      ...jwtUser,
      email,
      fullName,
      mustChangePassword,
      onboardingStep,
      onboardingComplete,
    },
    timings,
  };
}

/** Fetch the authenticated user for Server Components via the `atlantic_session` + signed `atlantic_profile_meta` cookies. */
export const getSession = cache(async function getSession(): Promise<ServerSession | null> {
  const totalStart = performance.now();
  const { sessionCookieName } = getServerEnv();
  const cookieStore = await cookies();
  const token = cookieStore.get(sessionCookieName)?.value;

  if (!token || isJwtExpired(token)) {
    return null;
  }

  const claims = decodeJwtPayload(token);
  const jwtUser = claims ? userFromJwtClaims(claims) : null;

  // Fast path: read signed profile-meta cookie for student accounts to avoid calling Django on every navigation.
  if (jwtUser && jwtUser.role === "student") {
    const metaRaw = cookieStore.get(PROFILE_META_COOKIE_NAME)?.value;
    const meta = decodeProfileMeta(metaRaw, String(jwtUser.id));
    if (meta) {
      return {
        token,
        fromCache: true,
        completedKeys: meta.completedKeys,
        user: {
          ...jwtUser,
          email: meta.email || jwtUser.email,
          fullName: meta.fullName || jwtUser.fullName,
          mustChangePassword: false,
          onboardingStep: meta.onboardingStep,
          onboardingComplete: meta.onboardingComplete,
        },
        timings: [{ name: "total", dur: performance.now() - totalStart, desc: "Session cookie cache" }],
      };
    }
  }

  const resolved = await resolveUserFromToken(token);
  if (resolved.unauthorized) {
    return null;
  }

  return { token, user: resolved.user, completedKeys: resolved.completedKeys, timings: resolved.timings };
});
