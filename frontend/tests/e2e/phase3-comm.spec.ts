import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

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

async function captureIfRequested(page: Page, projectName: string, slug: string) {
  const dir = process.env.PW_SCREENSHOT_DIR;
  if (!dir) return;
  fs.mkdirSync(dir, { recursive: true });
  await waitForMotionToSettle(page);
  await page.screenshot({
    path: path.join(dir, `${slug}-${projectName}.png`),
    fullPage: true,
  });
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
}

async function createOnboardedStudent(
  request: APIRequestContext,
  page: Page,
  origin: string,
  prefix: string,
) {
  const email = randomStudentEmail(prefix);
  const signup = await request.post("/api/auth/signup", {
    data: { email },
    headers: { Origin: origin },
  });
  expect(signup.status()).toBe(200);

  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("TempPassword@1");
  await page.getByRole("button", { name: "Log in" }).click();

  await expect(page).toHaveURL(/\/first-login\/set-password$/);
  await page.getByLabel("Current password", { exact: true }).fill("TempPassword@1");
  await page.getByLabel("New password", { exact: true }).fill("StudentPass@2026");
  await page.getByLabel("Confirm new password", { exact: true }).fill("StudentPass@2026");
  await page.getByRole("button", { name: /Save password and continue/i }).click();

  await expect(page).toHaveURL(/\/onboarding$/);
  await page.locator("#ob-name").fill("Ananya Mehta");
  await page.locator("#ob-personal-email").fill("ananya@gmail.com");
  await page.locator("#ob-gender").selectOption("Female");
  await page.locator("#ob-phone").fill("9876543210");
  await page.getByLabel("Same as phone").check();
  await page.locator("#ob-dob").fill("2006-04-12");
  await page.getByRole("button", { name: "Save and continue" }).click();

  await page.locator("#ob-degree").selectOption("1");
  await page.locator("#ob-program").selectOption("1");
  await page.locator("#ob-adm-year").fill("2024");
  await page.locator("#ob-grad-year").fill("2028");
  await page.locator("#ob-sem-1").fill("8.90");
  await page.getByRole("button", { name: "Save and continue" }).click();

  await page.locator("#CLASS_10-board").fill("CBSE");
  await page.locator("#CLASS_10-year").fill("2022");
  await page.locator("#CLASS_10-pct").fill("91.00");
  await page.locator('input[type="file"]').nth(0).setInputFiles({
    name: "Class10.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n%10"),
  });
  await page.getByRole("button", { name: "Save Class 10 qualification" }).click();
  await expect(page.getByText("Class 10 qualification uploaded and linked")).toBeVisible();

  await page.locator("#CLASS_12-board").fill("CBSE");
  await page.locator("#CLASS_12-year").fill("2024");
  await page.locator("#CLASS_12-pct").fill("88.00");
  await page.locator('input[type="file"]').nth(0).setInputFiles({
    name: "Class12.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n%12"),
  });
  await page.getByRole("button", { name: "Save Class 12 qualification" }).click();
  await expect(page.getByText("Class 12 qualification uploaded and linked")).toBeVisible();

  await page.locator('input[type="file"]').last().setInputFiles({
    name: "Ananya_CV.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n%CV"),
  });
  await page.getByRole("button", { name: "Upload resume" }).click();
  await expect(page.getByText(/Latest: Ananya_CV\.pdf/i)).toBeVisible();
  await page.getByRole("button", { name: "Complete onboarding" }).click();
  await expect(page).toHaveURL(/\/home$/);

  return email;
}

test.describe("Phase 3: Communication, Calendar, Offers & Help", () => {
  test("notifications sync bell, dashboard, and list counts across mark-read flows", async ({
    page,
    request,
    baseURL,
  }, testInfo) => {
    const origin = baseURL ?? "http://127.0.0.1:3100";
    await createOnboardedStudent(request, page, origin, "notif");

    // Check /home dashboard unread count matches header Bell badge
    const dashNotifCard = page.locator('main a[href="/notifications?status=new"]');
    await expect(dashNotifCard).toBeVisible();
    const dashboardUnread = Number.parseInt(
      (await dashNotifCard.locator("p").first().innerText()).trim(),
      10,
    );
    expect(dashboardUnread).toBeGreaterThan(0);

    const bellLink = page.locator('header a[href="/notifications"]');
    await expect(bellLink).toHaveAttribute(
      "aria-label",
      `Notifications (${dashboardUnread} unread)`,
    );

    // Go to /notifications and assert New tab matches unread count
    await bellLink.click();
    await expect(page).toHaveURL(/\/notifications/);
    await expect(page.getByRole("heading", { level: 1, name: "Notifications" })).toBeVisible();
    await expect(page.getByRole("tab", { name: `New (${dashboardUnread})` })).toBeVisible();
    await expect(page.getByText("New drive opened: Acme Systems")).toBeVisible();

    await captureIfRequested(page, testInfo.project.name, "notifications");
    await expectNoHorizontalOverflow(page);

    await waitForMotionToSettle(page);
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
      [],
    );

    // Mark all as read -> bell count resets to 0 and /home syncs to 0
    await page.getByRole("button", { name: "Mark all as read" }).click();
    await expect(page.getByRole("tab", { name: "New (0)" })).toBeVisible();
    await expect(bellLink).toHaveAttribute("aria-label", "Notifications");

    await page.goto("/home");
    await expect(dashNotifCard.locator("p").first()).toHaveText("0");
  });

  test("announcements auto-selects active cycle, shows pinned items, and renders sanitized HTML", async ({
    page,
    request,
    baseURL,
  }) => {
    const origin = baseURL ?? "http://127.0.0.1:3100";
    await createOnboardedStudent(request, page, origin, "announce");

    await page.goto("/announcements");
    await expect(page.getByRole("heading", { level: 1, name: "Announcements" })).toBeVisible();
    await expect(page.getByText(/Placement Cycle 2028/)).toBeVisible();
    await expect(page.getByText("Pinned").first()).toBeVisible();
    await expect(page.getByText("Semester 4 Academic Data Synced")).toBeVisible();
    await expect(page.getByText(/CGPA and backlog records up to/i)).toBeVisible();

    await expectNoHorizontalOverflow(page);
    await waitForMotionToSettle(page);
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
      [],
    );
  });

  test("calendar renders responsive schedule and downloads .ics event files", async ({
    page,
    request,
    baseURL,
  }, testInfo) => {
    const origin = baseURL ?? "http://127.0.0.1:3100";
    await createOnboardedStudent(request, page, origin, "calendar");

    await page.goto("/calendar");
    await expect(
      page.getByRole("heading", { level: 1, name: "Placement calendar" }),
    ).toBeVisible();
    await expect(page.getByText("AtlanticLabs · Online Assessment")).toBeVisible();

    if ((page.viewportSize()?.width ?? 1280) >= 768) {
      await expect(page.getByRole("button", { name: "Previous month" })).toBeVisible();
    } else {
      await expect(page.getByRole("button", { name: "Previous week" })).toBeVisible();
    }

    await captureIfRequested(page, testInfo.project.name, "calendar");
    await expectNoHorizontalOverflow(page);

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Add to calendar" }).first().click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.ics$/);

    await waitForMotionToSettle(page);
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
      [],
    );
  });

  test("offers confirm dialog/sheet updates pending offer status", async ({
    page,
    request,
    baseURL,
  }, testInfo) => {
    const origin = baseURL ?? "http://127.0.0.1:3100";
    await createOnboardedStudent(request, page, origin, "offers");

    await page.goto("/offers");
    await expect(page.getByRole("heading", { level: 1, name: "Offers" })).toBeVisible();
    await expect(page.getByText("Vertex Cloud")).toBeVisible();

    await captureIfRequested(page, testInfo.project.name, "offers");
    await expectNoHorizontalOverflow(page);

    await page.getByRole("button", { name: "Accept offer" }).click();
    await expect(page.getByText("Accept offer from Vertex Cloud?")).toBeVisible();
    await page.getByRole("button", { name: "Confirm acceptance" }).click();

    await expect(page.getByText(/Offer accepted from Vertex Cloud/i)).toBeVisible();
    await expect(page.getByText(/Response recorded \(accepted\)/i)).toBeVisible();

    await waitForMotionToSettle(page);
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
      [],
    );
  });

  test("help prefills from query params and positions mobile sticky bar cleanly above BottomNav", async ({
    page,
    request,
    baseURL,
  }, testInfo) => {
    const origin = baseURL ?? "http://127.0.0.1:3100";
    await createOnboardedStudent(request, page, origin, "help");

    await page.goto("/help?category=academic_correction&subject=Correction+request%3A+CGPA");
    await expect(page.getByRole("heading", { level: 1, name: "Help & support" })).toBeVisible();
    await expect(page.getByLabel("Subject")).toHaveValue("Correction request: CGPA");
    await expectNoHorizontalOverflow(page);

    if (testInfo.project.name.startsWith("mobile")) {
      const stickyBox = await page.getByTestId("help-mobile-sticky-bar").boundingBox();
      const bottomNavBox = await page
        .locator('nav[aria-label="Mobile navigation"]')
        .boundingBox();
      expect(stickyBox).not.toBeNull();
      expect(bottomNavBox).not.toBeNull();
      if (stickyBox && bottomNavBox) {
        expect(stickyBox.y + stickyBox.height).toBeLessThanOrEqual(bottomNavBox.y + 1);
      }
    }

    await page
      .getByLabel("Details")
      .fill("Please update my semester 4 SGPA based on the latest university ERP sheet.");
    const submitSelector = testInfo.project.name.startsWith("mobile")
      ? page.getByTestId("help-mobile-sticky-bar").getByRole("button", {
          name: /Send support request/i,
        })
      : page.locator('form#help-support-form button[type="submit"]');
    await submitSelector.click();

    await expect(page.getByText(/Support request submitted/i)).toBeVisible();

    await waitForMotionToSettle(page);
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
      [],
    );
  });
});
