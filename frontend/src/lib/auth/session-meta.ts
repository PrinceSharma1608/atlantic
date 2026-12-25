import { createHmac, timingSafeEqual } from "crypto";
import type { NextRequest, NextResponse } from "next/server";
import { isSecureRequest } from "@/lib/bff/proxy-utils";

export const PROFILE_META_COOKIE_NAME = "atlantic_profile_meta";
export const PROFILE_META_TTL_SECONDS = 300; // 5 minutes

export interface ProfileMetaPayload {
  sub: string;
  email: string;
  fullName: string;
  onboardingStep: number;
  onboardingComplete: boolean;
  completedKeys?: string[];
  exp: number;
}

function getSigningSecret(): string {
  return (
    process.env.SESSION_META_SECRET ||
    process.env.SESSION_SECRET ||
    `${process.env.SESSION_COOKIE_NAME ?? "atlantic_session"}:${process.env.BACKEND_URL ?? "local"}:meta-v1`
  );
}

function sign(encodedPayload: string): string {
  return createHmac("sha256", getSigningSecret()).update(encodedPayload).digest("base64url");
}

export function encodeProfileMeta(
  data: Omit<ProfileMetaPayload, "exp">,
  ttlSeconds = PROFILE_META_TTL_SECONDS,
): string {
  const payload: ProfileMetaPayload = {
    ...data,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = sign(encoded);
  return `${encoded}.${sig}`;
}

export function decodeProfileMeta(
  cookieValue: string | undefined | null,
  expectedUserId: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): ProfileMetaPayload | null {
  if (!cookieValue || !expectedUserId) return null;
  const dotIdx = cookieValue.indexOf(".");
  if (dotIdx <= 0) return null;
  const encoded = cookieValue.slice(0, dotIdx);
  const sig = cookieValue.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = sign(encoded);
  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as ProfileMetaPayload;
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.sub !== expectedUserId) return null;
    if (typeof parsed.exp !== "number" || parsed.exp <= nowSeconds) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setProfileMetaCookie(
  request: NextRequest,
  response: NextResponse,
  data: Omit<ProfileMetaPayload, "exp">,
): void {
  response.cookies.set({
    name: PROFILE_META_COOKIE_NAME,
    value: encodeProfileMeta(data),
    httpOnly: true,
    secure: isSecureRequest(request),
    sameSite: "lax",
    path: "/",
    maxAge: PROFILE_META_TTL_SECONDS,
  });
}

export function clearProfileMetaCookie(request: NextRequest, response: NextResponse): void {
  response.cookies.set({
    name: PROFILE_META_COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: isSecureRequest(request),
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}
