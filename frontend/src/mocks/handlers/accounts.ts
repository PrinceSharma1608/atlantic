import { delay, HttpResponse, http } from "msw";
import { OTP_MAX_ATTEMPTS } from "@/lib/config/constants";
import { decodeJwtPayload } from "@/lib/auth/jwt";
import { STUDENT_EMAIL_REGEX } from "@/lib/validation/email";
import { getMockDb, type MockAccount } from "@/mocks/data/seed";

function encodeBase64Url(obj: object): string {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Generate a 1-hour JWT matching the real backend claims (`user_id`, `role`, `exp`). */
export function createMockJwt(account: MockAccount): string {
  const header = encodeBase64Url({ alg: "HS256", typ: "JWT" });
  const now = Math.floor(Date.now() / 1000);
  const payload = encodeBase64Url({
    user_id: account.id,
    role: account.role,
    iat: now,
    exp: now + 3600,
  });
  return `${header}.${payload}.mock-signature`;
}

async function mockDelay() {
  if (process.env.NODE_ENV === "test") return;
  await delay(180);
}

export function findAccountFromAuthHeader(request: Request): MockAccount | null {
  const authHeader = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  if (!match?.[1]) return null;
  const claims = decodeJwtPayload(match[1]);
  if (!claims?.user_id) return null;
  return getMockDb().accounts.find((a) => a.id === String(claims.user_id)) ?? null;
}

function extractRegNoFromEmail(email: string): string {
  const match = /\.(24\d{8})@/i.exec(email);
  return match?.[1] ?? `24${String(Math.floor(10_000_000 + Math.random() * 89_999_999))}`;
}

export function createAccountHandlers(baseUrl: string) {
  return [
    http.post(`${baseUrl}/api/accounts/signup/`, async ({ request }) => {
      await mockDelay();
      const body = (await request.json().catch(() => ({}))) as { email?: string };
      const email = (body.email ?? "").trim().toLowerCase();

      if (email.startsWith("fail.")) {
        return HttpResponse.json({ message: "Failed to send password" }, { status: 503 });
      }
      if (!email || !STUDENT_EMAIL_REGEX.test(email)) {
        return HttpResponse.json({ message: "Invalid MUJ student email" }, { status: 400 });
      }

      const db = getMockDb();
      if (db.accounts.some((a) => a.email === email)) {
        return HttpResponse.json({ message: "Already registered" }, { status: 409 });
      }

      db.accounts.push({
        id: extractRegNoFromEmail(email),
        email,
        password: "TempPassword@1",
        role: "student",
        full_name: "",
        must_change_password: true,
        onboarding_step: 0,
        onboarding_complete: false,
      });

      return HttpResponse.json({ message: "Password sent successfully" }, { status: 200 });
    }),

    http.post(`${baseUrl}/api/accounts/login/`, async ({ request }) => {
      await mockDelay();
      const body = (await request.json().catch(() => ({}))) as {
        email?: string;
        password?: string;
      };
      const email = (body.email ?? "").trim().toLowerCase();
      const password = body.password ?? "";

      if (email === "ratelimit@muj.manipal.edu" || email === "ratelimit@jaipur.manipal.edu") {
        return HttpResponse.json(
          { message: "Too many login attempts" },
          { status: 429, headers: { "Retry-After": "30" } },
        );
      }
      if (email === "badreq@muj.manipal.edu") {
        return HttpResponse.json({ message: "Missing credentials" }, { status: 400 });
      }

      const db = getMockDb();
      const account = db.accounts.find((a) => a.email === email && a.password === password);
      if (!account) {
        return HttpResponse.json({ message: "Invalid credentials" }, { status: 401 });
      }

      return HttpResponse.json({ token: createMockJwt(account) }, { status: 200 });
    }),

    http.post(`${baseUrl}/api/accounts/resetpw/`, async ({ request }) => {
      await mockDelay();
      const body = (await request.json().catch(() => ({}))) as { email?: string };
      const email = (body.email ?? "").trim().toLowerCase();

      if (email.startsWith("err500.")) {
        return HttpResponse.json({ message: "Internal error" }, { status: 500 });
      }
      if (email.startsWith("fail.")) {
        return HttpResponse.json({ message: "Failed to send reset email" }, { status: 503 });
      }

      const db = getMockDb();
      db.pendingOtps.set(email, {
        otp: "1234567",
        expiresAt: Date.now() + 5 * 60 * 1000,
        attemptsLeft: OTP_MAX_ATTEMPTS,
      });
      return HttpResponse.json({ message: "OTP sent successfully" }, { status: 200 });
    }),

    http.post(`${baseUrl}/api/accounts/validateotp/`, async ({ request }) => {
      await mockDelay();
      const body = (await request.json().catch(() => ({}))) as {
        email?: string;
        otp?: string | number;
      };
      const email = (body.email ?? "").trim().toLowerCase();
      const otp = String(body.otp ?? "");
      const record = getMockDb().pendingOtps.get(email);

      if (!record || record.expiresAt < Date.now() || record.attemptsLeft <= 0) {
        return HttpResponse.json({ message: "Invalid or expired OTP" }, { status: 400 });
      }

      if (record.otp !== otp) {
        record.attemptsLeft -= 1;
        return HttpResponse.json({ message: "Invalid OTP" }, { status: 400 });
      }

      return HttpResponse.json({ message: "OTP validated successfully" }, { status: 200 });
    }),

    http.post(`${baseUrl}/api/accounts/newpw/`, async ({ request }) => {
      await mockDelay();
      const body = (await request.json().catch(() => ({}))) as {
        email?: string;
        otp?: string | number;
        new_password?: string;
      };
      const email = (body.email ?? "").trim().toLowerCase();
      const otp = String(body.otp ?? "");
      const newPassword = body.new_password ?? "";

      if (email.startsWith("errnewpw500.") || newPassword === "Trigger500Error!") {
        return HttpResponse.json({ message: "Internal error" }, { status: 500 });
      }

      const db = getMockDb();
      const record = db.pendingOtps.get(email);
      if (!record || record.otp !== otp) {
        return HttpResponse.json({ message: "Invalid OTP" }, { status: 400 });
      }

      const account = db.accounts.find((a) => a.email === email);
      if (account && newPassword) {
        account.password = newPassword;
      }
      db.pendingOtps.delete(email);
      return HttpResponse.json({ message: "Password changed successfully" }, { status: 200 });
    }),

    http.get(`${baseUrl}/api/accounts/me/`, async ({ request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) {
        return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      }
      return HttpResponse.json({
        email: account.email,
        full_name: account.full_name,
        must_change_password: account.must_change_password,
        onboarding_step: account.onboarding_step,
        onboarding_complete: account.onboarding_complete,
      });
    }),

    http.post(`${baseUrl}/api/accounts/change-password/`, async ({ request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) {
        return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      }
      const body = (await request.json().catch(() => ({}))) as {
        current_password?: string;
        new_password?: string;
      };
      if (body.current_password && body.current_password !== account.password) {
        return HttpResponse.json({ message: "Current password is incorrect" }, { status: 400 });
      }
      if (body.new_password) {
        account.password = body.new_password;
      }
      account.must_change_password = false;
      return HttpResponse.json({ message: "Password updated successfully" }, { status: 200 });
    }),

    http.post(`${baseUrl}/api/accounts/logout/`, async () => {
      return HttpResponse.json({ message: "Logged out" }, { status: 200 });
    }),
  ];
}
