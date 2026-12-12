import { cookies } from "next/headers";
import type { MeResponseDto } from "@/types/api";
import type { User } from "@/types/domain";
import { getServerEnv } from "@/lib/config/env";
import { BFF_JSON_TIMEOUT_MS } from "@/lib/config/constants";
import { decodeJwtPayload, isJwtExpired, userFromJwtClaims } from "./jwt";

export interface ServerSession {
  token: string;
  user: User;
}

function mapMeDtoToUser(dto: MeResponseDto): User {
  return {
    id: dto.id,
    email: dto.email,
    role: dto.role,
    fullName: dto.full_name,
    mustChangePassword: dto.must_change_password,
    onboardingStep: dto.onboarding_step,
    onboardingComplete: dto.onboarding_complete,
  };
}

/**
 * Fetch the authenticated user for Server Components via the `kite_session` cookie.
 * Returns null if unauthenticated or expired.
 */
export async function getSession(): Promise<ServerSession | null> {
  const { backendUrl, sessionCookieName } = getServerEnv();
  const cookieStore = await cookies();
  const token = cookieStore.get(sessionCookieName)?.value;

  if (!token || isJwtExpired(token)) {
    return null;
  }

  const claims = decodeJwtPayload(token);

  try {
    const response = await fetch(`${backendUrl}/accounts/me/`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(BFF_JSON_TIMEOUT_MS),
    });

    if (response.status === 401) {
      return null;
    }

    if (response.ok) {
      const dto = (await response.json()) as MeResponseDto;
      return { token, user: mapMeDtoToUser(dto) };
    }
  } catch {
    // Fall back to JWT claims if /accounts/me/ is not yet implemented or temporarily unreachable.
  }

  if (!claims) return null;
  return { token, user: userFromJwtClaims(claims) };
}
