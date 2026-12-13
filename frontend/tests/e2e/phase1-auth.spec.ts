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
    await expect(page.getByRole("heading", { name: /Get your Kite password/i })).toBeVisible();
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

  test("login handles 401, 429 countdown, valid login to /home, and logout", async ({
    page,
  }, testInfo) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: /Log in to MUJ Kite/i })).toBeVisible();
    await waitForMotionToSettle(page);

    if (
      process.env.PW_SCREENSHOT_DIR &&
      (testInfo.project.name === "desktop-1280" || testInfo.project.name === "mobile-375")
    ) {
      await page.screenshot({
        path: `${process.env.PW_SCREENSHOT_DIR}/login-${testInfo.project.name}.png`,
      });
    }

    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
      [],
    );

    // 401 generic error
    await page.getByLabel("Email", { exact: true }).fill("demo.2400000001@muj.manipal.edu");
    await page.getByLabel("Password", { exact: true }).fill("WrongPassword1");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByText("Invalid email or password")).toBeVisible();

    // 429 countdown
    await page.getByLabel("Email", { exact: true }).fill("ratelimit@muj.manipal.edu");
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

  test("forgot password 3-step OTP flow resets password without leaking secrets in URL", async ({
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

    await page.goto("/forgot-password");
    await page.getByLabel("MUJ Email", { exact: true }).fill(email);
    await page.getByRole("button", { name: /Send verification code/i }).click();

    await expect(page).toHaveURL(/\/forgot-password\/verify$/);
    expect(page.url()).not.toContain(encodeURIComponent(email));

    // Refreshing /forgot-password/verify clears in-memory state and returns cleanly to step 1
    await page.reload();
    await expect(page).toHaveURL(/\/forgot-password$/);

    // Re-submit step 1 to proceed through OTP validation
    await page.getByLabel("MUJ Email", { exact: true }).fill(email);
    await page.getByRole("button", { name: /Send verification code/i }).click();
    await expect(page).toHaveURL(/\/forgot-password\/verify$/);

    // Invalid OTP first
    const otpBoxes = [0, 1, 2, 3, 4, 5].map((i) => page.getByLabel(`Digit ${i + 1} of 6`));
    for (const box of otpBoxes) {
      await box.fill("0");
    }
    await page.getByRole("button", { name: "Verify code" }).click();
    await expect(page.getByText(/Invalid OTP/i)).toBeVisible();

    // Valid OTP
    const validDigits = ["1", "2", "3", "4", "5", "6"];
    for (let i = 0; i < 6; i++) {
      await otpBoxes[i]!.fill(validDigits[i]!);
    }
    await page.getByRole("button", { name: "Verify code" }).click();

    await expect(page).toHaveURL(/\/forgot-password\/new$/);
    expect(page.url()).not.toContain("123456");

    await page.getByLabel("New password", { exact: true }).fill("NewStrong@2026");
    await page.getByLabel("Confirm password", { exact: true }).fill("NewStrong@2026");
    await page.getByRole("button", { name: /Save new password/i }).click();

    await expect(page).toHaveURL(/\/login$/);
  });

  test("first login set-password -> 3-step onboarding -> home + session expiry return URL", async ({
    page,
    request,
    baseURL,
  }, testInfo) => {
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

    // Routed to 3-step onboarding
    await expect(page).toHaveURL(/\/onboarding$/);
    await waitForMotionToSettle(page);
    if (
      process.env.PW_SCREENSHOT_DIR &&
      (testInfo.project.name === "desktop-1280" || testInfo.project.name === "mobile-375")
    ) {
      await page.screenshot({
        path: `${process.env.PW_SCREENSHOT_DIR}/onboarding-${testInfo.project.name}.png`,
      });
    }

    await page.getByLabel("Full name", { exact: true }).fill("Aarav Mehta");
    await page.getByLabel("Mobile number", { exact: true }).fill("9876543210");
    await page.getByLabel("Personal email", { exact: true }).fill("aarav.mehta@gmail.com");
    await page.getByRole("button", { name: "Continue" }).click();

    // Step 2: links
    await expect(page.getByRole("heading", { name: /Profiles & links/i })).toBeVisible();
    await page.getByLabel("GitHub URL", { exact: true }).fill("https://github.com/aarav-muj");
    await page.getByRole("button", { name: "Continue" }).click();

    // Step 3: upload PDF resume
    await expect(page.getByRole("heading", { name: /Upload your resume/i })).toBeVisible();
    await page.locator('input[type="file"]').setInputFiles({
      name: "Aarav_Resume.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%Mock PDF"),
    });
    await expect(page.getByText("Aarav_Resume.pdf")).toBeVisible();
    await page.getByRole("button", { name: /Finish setup/i }).click();

    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByRole("heading", { level: 1, name: /Hi, Aarav/i })).toBeVisible();

    // Simulate 401 session expiry on proxied endpoint and verify return URL flow
    await page.route("**/api/proxy/**", (route) =>
      route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ message: "Session expired", requestId: "req-exp" }),
      }),
    );
    await page.reload();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByText(/Session expired/i).first()).toBeVisible();
    await page.unroute("**/api/proxy/**");
    await page.getByRole("button", { name: "Log in again" }).click();

    await expect(page).toHaveURL(/\/login\?reason=expired&next=%2Fhome/);
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill("StudentPass@2026");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/home$/);
  });
});
