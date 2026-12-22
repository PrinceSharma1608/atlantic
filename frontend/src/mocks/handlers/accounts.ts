import { delay, HttpResponse, http } from "msw";
import { OTP_MAX_ATTEMPTS } from "@/lib/config/constants";
import { decodeJwtPayload } from "@/lib/auth/jwt";
import { STAFF_EMAIL_REGEX, STUDENT_EMAIL_REGEX } from "@/lib/validation/email";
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

const passwordChallengeMap = new Map<string, string>();

export function createAccountHandlers(baseUrl: string) {
  return [
    http.post(`${baseUrl}/api/accounts/signup/`, async ({ request }) => {
      await mockDelay();
      const body = (await request.json().catch(() => ({}))) as { email?: string; name?: string };
      const email = (body.email ?? "").trim().toLowerCase();

      if (email.startsWith("fail.")) {
        return HttpResponse.json({ message: "Failed to send password" }, { status: 503 });
      }
      const isStudent = STUDENT_EMAIL_REGEX.test(email);
      const isStaff = STAFF_EMAIL_REGEX.test(email);
      if (!email || (!isStudent && !isStaff)) {
        return HttpResponse.json({ message: "Invalid MUJ email" }, { status: 400 });
      }

      const db = getMockDb();
      if (db.accounts.some((a) => a.email === email)) {
        return HttpResponse.json({ message: "Already registered" }, { status: 409 });
      }

      db.accounts.push({
        id: isStaff ? String(db.accounts.length + 100) : extractRegNoFromEmail(email),
        email,
        password: "TempPassword@1",
        role: isStaff ? "tpo" : "student",
        full_name: isStaff && body.name?.trim() ? body.name.trim() : "",
        must_change_password: true,
        onboarding_step: isStaff ? 3 : 0,
        onboarding_complete: isStaff,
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

      if (account.must_change_password) {
        const challengeToken = `pwc_${account.id}_${Date.now()}`;
        passwordChallengeMap.set(challengeToken, account.id);
        return HttpResponse.json(
          {
            first_login: true,
            password_change_required: true,
            password_change_token: challengeToken,
            expires_in: 600,
            role: account.role,
          },
          { status: 200 },
        );
      }

      return HttpResponse.json(
        {
          token: createMockJwt(account),
          first_login: false,
          password_change_required: false,
          role: account.role,
        },
        { status: 200 },
      );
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

    http.post(`${baseUrl}/api/accounts/change-password/`, async ({ request }) => {
      await mockDelay();
      const body = (await request.json().catch(() => ({}))) as {
        password_change_token?: string;
        current_password?: string;
        new_password?: string;
      };

      const db = getMockDb();
      let account: MockAccount | null = null;

      if (body.password_change_token) {
        const accountId = passwordChallengeMap.get(body.password_change_token);
        if (!accountId) {
          return HttpResponse.json(
            { message: "Invalid or expired password change token" },
            { status: 401 },
          );
        }
        account = db.accounts.find((a) => a.id === accountId) ?? null;
        if (account) {
          passwordChallengeMap.delete(body.password_change_token);
        }
      } else {
        account = findAccountFromAuthHeader(request);
        if (!account) {
          return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
        }
        if (!body.current_password || body.current_password !== account.password) {
          return HttpResponse.json({ message: "Current password is incorrect" }, { status: 400 });
        }
      }

      if (!account) {
        return HttpResponse.json({ message: "Account not found" }, { status: 401 });
      }

      if (!body.new_password || body.new_password.length < 8) {
        return HttpResponse.json({ message: "Password is too short" }, { status: 400 });
      }

      account.password = body.new_password;
      account.must_change_password = false;
      return HttpResponse.json(
        {
          message: "Password updated successfully",
          token: createMockJwt(account),
          first_login: false,
          password_change_required: false,
          role: account.role,
        },
        { status: 200 },
      );
    }),

    http.post(`${baseUrl}/api/accounts/select-role/`, async ({ request }) => {
      await mockDelay();
      const body = (await request.json().catch(() => ({}))) as {
        role_selection_token?: string;
        role?: string;
      };
      if (!body.role_selection_token || (body.role !== "TPO" && body.role !== "HOD")) {
        return HttpResponse.json({ message: "Invalid role selection" }, { status: 400 });
      }
      const staffRole = body.role === "HOD" ? "HoD" : "TPO";
      const now = Math.floor(Date.now() / 1000);
      const header = encodeBase64Url({ alg: "HS256", typ: "JWT" });
      const payload = encodeBase64Url({
        user_id: 900,
        role: "tpo",
        staff_role: staffRole,
        iat: now,
        exp: now + 3600,
      });
      return HttpResponse.json(
        {
          token: `${header}.${payload}.mock-signature`,
          role: "tpo",
          staff_role: staffRole,
          role_selection_required: false,
        },
        { status: 200 },
      );
    }),

    http.post(`${baseUrl}/api/accounts/logout/`, async () => {
      return HttpResponse.json({ message: "Logged out" }, { status: 200 });
    }),
  ];
}
