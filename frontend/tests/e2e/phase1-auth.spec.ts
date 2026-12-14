import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

function randomStudentEmail(prefix: string): string {
  const digits = Math.floor(10_000_000 + Math.random() * 89_999_999);
  return `${prefix}.24${digits}@muj.manipal.edu`;
}

async function waitForMotionToSettle(page: Page) {
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll<HTMLElement>('[style*="opacity"]')).every(
      (el) => Number.parseFloat(getComputedStyle(el).opacity) >= 0.99,
    ),
  );
}

test.describe("Phase 1: Auth & Onboarding flows", () => {
  test("signup handles 200 check-inbox, 409 conflict, and 503 email failure + axe clean", async ({
    page,
  }) => {
    const freshEmail = randomStudentEmail("signup");
    await page.goto("/signup");
    await expect(page.getByRole("heading", { name: /Get your MUJ ATLANTIC password/i })).toBeVisible();
    await waitForMotionToSettle(page);

    const scrollCheck = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(scrollCheck.scrollWidth).toBeLessThanOrEqual(scrollCheck.innerWidth);

    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
      [],
    );

    // 409 already registered
    await page.getByLabel("MUJ Student Email").fill("demo.2400000001@muj.manipal.edu");
    await page.getByRole("button", { name: /Send password to my email/i }).click();
    await expect(page.getByText(/This email is already registered/i)).toBeVisible();

    // 503 email send failure
    await page.getByLabel("MUJ Student Email").fill("fail.2400000503@muj.manipal.edu");
    await page.getByRole("button", { name: /Send password to my email/i }).click();
    await expect(page.getByText(/We couldn't send the email/i)).toBeVisible();

    // 200 success
    await page.getByLabel("MUJ Student Email").fill(freshEmail);
    await page.getByRole("button", { name: /Send password to my email/i }).click();
    await expect(page.getByRole("heading", { name: /Check your inbox/i })).toBeVisible();
    await expect(page.getByText(freshEmail)).toBeVisible();
    await expect(page.getByRole("button", { name: /Resend in/i })).toBeDisabled();
  });

  test("login handles 400/401, 429 countdown, valid login to /home, and logout", async ({
    page,
  }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: /Log in to MUJ Atlantic/i })).toBeVisible();
    await waitForMotionToSettle(page);

    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
      [],
    );

    // 400 & 401 generic error
    await page.getByLabel("Email", { exact: true }).fill("badreq@muj.manipal.edu");
    await page.getByLabel("Password", { exact: true }).fill("abc");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByText("Invalid email or password")).toBeVisible();

    // 429 countdown
    await page.getByLabel("Email", { exact: true }).fill("ratelimit@jaipur.manipal.edu");
    await page.getByLabel("Password", { exact: true }).fill("AnyPassword1");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByText(/Too many attempts/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /Try again in/i })).toBeDisabled();

    // Fresh page for clean valid login
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill("demo.2400000001@muj.manipal.edu");
    await page.getByLabel("Password", { exact: true }).fill("Demo@12345");
    await page.getByRole("button", { name: "Log in" }).click();

    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByRole("heading", { level: 1, name: /Hi, Prince/i })).toBeVisible();

    // Logout from desktop account menu or mobile More sheet
    const accountMenuBtn = page.getByRole("button", { name: "Account menu" });
    if (await accountMenuBtn.isVisible()) {
      await accountMenuBtn.click();
      await page.getByRole("menuitem", { name: /Log out/i }).click();
    } else {
      await page.getByRole("button", { name: "Open more navigation" }).click();
      await page.getByRole("button", { name: /Log out/i }).click();
    }
    await expect(page).toHaveURL(/\/login$/);
  });

  test("forgot password 7-digit OTP flow handles 500 error, refresh reset, and succeeds without URL leaks", async ({
    page,
    request,
    baseURL,
  }) => {
    const email = randomStudentEmail("reset");
    const signupRes = await request.post("/api/auth/signup", {
      data: { email },
      headers: { Origin: baseURL ?? "http://127.0.0.1:3100" },
    });
    expect(signupRes.status()).toBe(200);

    // 500 on /resetpw/ stays on step 1 and shows retryable error
    await page.goto("/forgot-password");
    await page.getByLabel("MUJ Email", { exact: true }).fill("err500.2412345678@muj.manipal.edu");
    await page.getByRole("button", { name: /Send verification code/i }).click();
    await expect(page.getByText("Something went wrong, try again.")).toBeVisible();
    await expect(page).toHaveURL(/\/forgot-password$/);

    // Valid resetpw request
    await page.getByLabel("MUJ Email", { exact: true }).fill(email);
    await page.getByRole("button", { name: /Send verification code/i }).click();

    await expect(page).toHaveURL(/\/forgot-password\/verify$/);
    expect(page.url()).not.toContain(encodeURIComponent(email));

    // Refreshing /forgot-password/verify clears in-memory state and returns cleanly to step 1
    await page.reload();
    await expect(page).toHaveURL(/\/forgot-password$/);

    // Re-submit step 1 to proceed through 7-digit OTP validation
    await page.getByLabel("MUJ Email", { exact: true }).fill(email);
    await page.getByRole("button", { name: /Send verification code/i }).click();
    await expect(page).toHaveURL(/\/forgot-password\/verify$/);

    // Invalid 7-digit OTP first
    const otpBoxes = [0, 1, 2, 3, 4, 5, 6].map((i) => page.getByLabel(`Digit ${i + 1} of 7`));
    for (const box of otpBoxes) {
      await box.fill("0");
    }
    await page.getByRole("button", { name: "Verify code" }).click();
    await expect(page.getByText(/Invalid OTP/i)).toBeVisible();

    // Valid 7-digit OTP
    const validDigits = ["1", "2", "3", "4", "5", "6", "7"];
    for (let i = 0; i < 7; i++) {
      await otpBoxes[i]!.fill(validDigits[i]!);
    }
    await page.getByRole("button", { name: "Verify code" }).click();

    await expect(page).toHaveURL(/\/forgot-password\/new$/);
    expect(page.url()).not.toContain("1234567");

    await page.getByLabel("New password", { exact: true }).fill("Trigger500Error!");
    await page.getByLabel("Confirm password", { exact: true }).fill("Trigger500Error!");
    await page.getByRole("button", { name: /Save new password/i }).click();
    await expect(page.getByText("Something went wrong, try again.")).toBeVisible();
    await expect(page).toHaveURL(/\/forgot-password\/new$/);

    await page.getByLabel("New password", { exact: true }).fill("NewStrong@2026");
    await page.getByLabel("Confirm password", { exact: true }).fill("NewStrong@2026");
    await page.getByRole("button", { name: /Save new password/i }).click();

    await expect(page).toHaveURL(/\/login$/);
  });

  test("tpo login with @jaipur.manipal.edu routes away from student /home to /admin/dashboard", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill("tpo@jaipur.manipal.edu");
    await page.getByLabel("Password", { exact: true }).fill("Admin@12345");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/admin\/dashboard$/);
  });

  test("first login set-password -> empty-name onboarding (phone/WA/DOB) -> home + friendly session expiry", async ({
    page,
    request,
    baseURL,
  }) => {
    const email = randomStudentEmail("onboard");
    const signupRes = await request.post("/api/auth/signup", {
      data: { email },
      headers: { Origin: baseURL ?? "http://127.0.0.1:3100" },
    });
    expect(signupRes.status()).toBe(200);

    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill("TempPassword@1");
    await page.getByRole("button", { name: "Log in" }).click();

    // Routed to forced password change
    await expect(page).toHaveURL(/\/first-login\/set-password$/);
    await page.getByLabel("Current password", { exact: true }).fill("TempPassword@1");
    await page.getByLabel("New password", { exact: true }).fill("StudentPass@2026");
    await page.getByLabel("Confirm new password", { exact: true }).fill("StudentPass@2026");
    await page.getByRole("button", { name: /Save password and continue/i }).click();

    // Routed to 3-step Sprint 02 onboarding with empty full name
    await expect(page).toHaveURL(/\/onboarding$/);
    const fullNameInput = page.locator("#ob-name");
    await expect(fullNameInput).toHaveValue("");
    await fullNameInput.fill("Aarav Mehta");
    await page.locator("#ob-personal-email").fill("aarav@gmail.com");
    await page.locator("#ob-gender").selectOption("Male");
    await page.locator("#ob-phone").fill("9876543210");
    await page.getByLabel("Same as phone").check();
    await page.locator("#ob-dob").fill("2006-05-14");
    await page.getByRole("button", { name: "Save and continue" }).click();

    // Step 2: Academic details
    await page.locator("#ob-degree").selectOption("1");
    await page.locator("#ob-program").selectOption("1");
    await page.locator("#ob-adm-year").fill("2024");
    await page.locator("#ob-grad-year").fill("2028");
    await page.locator("#ob-sem-1").fill("8.50");
    await page.getByRole("button", { name: "Save and continue" }).click();

    // Step 3: upload Class 10, Class 12, and PDF resume
    await page.locator("#CLASS_10-board").fill("CBSE");
    await page.locator("#CLASS_10-year").fill("2022");
    await page.locator("#CLASS_10-pct").fill("92.00");
    await page.locator('input[type="file"]').nth(0).setInputFiles({
      name: "Class10.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%10"),
    });
    await page.getByRole("button", { name: "Save Class 10 qualification" }).click();
    await expect(page.getByText("Class 10 qualification uploaded and linked")).toBeVisible();

    await page.locator("#CLASS_12-board").fill("CBSE");
    await page.locator("#CLASS_12-year").fill("2024");
    await page.locator("#CLASS_12-pct").fill("88.50");
    await page.locator('input[type="file"]').nth(0).setInputFiles({
      name: "Class12.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%12"),
    });
    await page.getByRole("button", { name: "Save Class 12 qualification" }).click();
    await expect(page.getByText("Class 12 qualification uploaded and linked")).toBeVisible();

    await page.locator('input[type="file"]').last().setInputFiles({
      name: "Aarav_Resume.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%Mock PDF"),
    });
    await page.getByRole("button", { name: "Upload resume" }).click();
    await expect(page.getByText(/Latest: Aarav_Resume\.pdf/i)).toBeVisible();
    await page.getByRole("button", { name: "Complete onboarding" }).click();

    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByRole("heading", { level: 1, name: /Hi, Aarav/i })).toBeVisible();

    // Simulate 401 session expiry on proxied endpoint and verify friendly modal + return URL flow
    await page.route("**/api/proxy/**", (route) =>
      route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ message: "Session expired", requestId: "req-exp" }),
      }),
    );
    await page.reload();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByText(/Your 1-hour session has ended/i)).toBeVisible();
    await page.unroute("**/api/proxy/**");
    await page.getByRole("button", { name: "Log in again" }).click();

    await expect(page).toHaveURL(/\/login\?reason=expired&next=%2Fhome/);
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill("StudentPass@2026");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/home$/);
  });
});
