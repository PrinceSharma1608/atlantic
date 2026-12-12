import { delay, HttpResponse, http } from "msw";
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

export function createMockJwt(account: MockAccount): string {
  const header = encodeBase64Url({ alg: "HS256", typ: "JWT" });
  const now = Math.floor(Date.now() / 1000);
  const payload = encodeBase64Url({
    user_id: account.id,
    email: account.email,
    role: account.role,
    full_name: account.full_name,
    must_change_password: account.must_change_password,
    onboarding_step: account.onboarding_step,
    onboarding_complete: account.onboarding_complete,
    iat: now,
    exp: now + 8 * 3600,
  });
  return `${header}.${payload}.mock-signature`;
}

async function mockDelay() {
  if (process.env.NODE_ENV === "test") return;
  await delay(200);
}

export function findAccountFromAuthHeader(request: Request): MockAccount | null {
  const authHeader = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  if (!match?.[1]) return null;
  const claims = decodeJwtPayload(match[1]);
  if (!claims?.email) return null;
  return getMockDb().accounts.find((a) => a.email === claims.email) ?? null;
}

export function createAccountHandlers(baseUrl: string) {
  return [
    http.post(`${baseUrl}/accounts/signup/`, async ({ request }) => {
      await mockDelay();
      const body = (await request.json().catch(() => ({}))) as { email?: string };
      const email = (body.email ?? "").trim().toLowerCase();

      if (email.startsWith("fail503.")) {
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
        id: db.accounts.length + 10,
        email,
        password: "TempPassword@1",
        role: "student",
        full_name: email.split(".")[0] ?? "Student",
        must_change_password: true,
        onboarding_step: 0,
        onboarding_complete: false,
      });

      return HttpResponse.json({ message: "Password sent successfully" }, { status: 200 });
    }),

    http.post(`${baseUrl}/accounts/logon/`, async ({ request }) => {
      await mockDelay();
      const body = (await request.json().catch(() => ({}))) as {
        email?: string;
        password?: string;
      };
      const email = (body.email ?? "").trim().toLowerCase();
      const password = body.password ?? "";

      if (email === "ratelimit@muj.manipal.edu") {
        return HttpResponse.json(
          { message: "Too many login attempts" },
          { status: 429, headers: { "Retry-After": "30" } },
        );
      }

      const db = getMockDb();
      const account = db.accounts.find((a) => a.email === email && a.password === password);
      if (!account) {
        return HttpResponse.json({ message: "Invalid credentials" }, { status: 401 });
      }

      return HttpResponse.json({ token: createMockJwt(account) }, { status: 200 });
    }),

    http.post(`${baseUrl}/accounts/resetpw/`, async ({ request }) => {
      await mockDelay();
      const body = (await request.json().catch(() => ({}))) as { email?: string };
      const email = (body.email ?? "").trim().toLowerCase();

      if (email.startsWith("fail503.")) {
        return HttpResponse.json({ message: "Failed to send reset email" }, { status: 503 });
      }

      const db = getMockDb();
      db.pendingOtps.set(email, {
        otp: "123456",
        expiresAt: Date.now() + 5 * 60 * 1000,
      });
      return HttpResponse.json({ message: "OTP sent successfully" }, { status: 200 });
    }),

    http.post(`${baseUrl}/accounts/validate/`, async ({ request }) => {
      await mockDelay();
      const body = (await request.json().catch(() => ({}))) as {
        email?: string;
        otp?: string | number;
      };
      const email = (body.email ?? "").trim().toLowerCase();
      const otp = String(body.otp ?? "");
      const record = getMockDb().pendingOtps.get(email);

      if (!record || record.expiresAt < Date.now() || record.otp !== otp) {
        return HttpResponse.json({ message: "Invalid OTP" }, { status: 400 });
      }

      return HttpResponse.json({ message: "OTP validated successfully" }, { status: 200 });
    }),

    http.post(`${baseUrl}/accounts/newpw/`, async ({ request }) => {
      await mockDelay();
      const body = (await request.json().catch(() => ({}))) as {
        email?: string;
        otp?: string | number;
        new_password?: string;
      };
      const email = (body.email ?? "").trim().toLowerCase();
      const otp = String(body.otp ?? "");
      const newPassword = body.new_password ?? "";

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

    http.get(`${baseUrl}/accounts/me/`, async ({ request }) => {
      await mockDelay();
      const account = findAccountFromAuthHeader(request);
      if (!account) {
        return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
      }
      return HttpResponse.json({
        id: account.id,
        email: account.email,
        role: account.role,
        full_name: account.full_name,
        must_change_password: account.must_change_password,
        onboarding_step: account.onboarding_step,
        onboarding_complete: account.onboarding_complete,
      });
    }),

    http.post(`${baseUrl}/accounts/change-password/`, async ({ request }) => {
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

    http.post(`${baseUrl}/accounts/logout/`, async () => {
      return HttpResponse.json({ message: "Logged out" }, { status: 200 });
    }),
  ];
}
