import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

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

async function loginAsTpo(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("tpo@jaipur.manipal.edu");
  await page.getByLabel("Password", { exact: true }).fill("Admin@12345");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
}

test.describe("Phase 4: TPO Admin Portal (Reduced Scope)", () => {
  test("guards enforce strict role separation between student and tpo sessions", async ({
    page,
  }, testInfo) => {
    // Student cannot visit /admin/*
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill("demo.2400000001@muj.manipal.edu");
    await page.getByLabel("Password", { exact: true }).fill("Demo@12345");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/home$/);

    await page.goto("/admin/imports");
    await expect(page).toHaveURL(/\/home$/);
    await page.goto("/admin/students");
    await expect(page).toHaveURL(/\/home$/);

    // Log out and log in as TPO
    const accountMenuBtn = page.getByRole("button", { name: "Account menu" });
    if (await accountMenuBtn.isVisible()) {
      await accountMenuBtn.click();
      await page.getByRole("menuitem", { name: /Log out/i }).click();
    } else {
      await page.getByRole("button", { name: "Open more navigation" }).click();
      await page.getByRole("button", { name: /Log out/i }).click();
    }
    await expect(page).toHaveURL(/\/login$/);

    await loginAsTpo(page);
    if (testInfo.project.name === "desktop-1280" || testInfo.project.name === "mobile-375") {
      await captureIfRequested(page, testInfo.project.name, "admin-dashboard");
    }
    await page.goto("/home");
    await expect(page).toHaveURL(/\/admin\/dashboard$/);
  });

  test("excel/csv import dry-run catches row errors, commits only on confirmation, and updates history", async ({
    page,
  }, testInfo) => {
    await loginAsTpo(page);
    await page.goto("/admin/imports");
    await expect(
      page.getByRole("heading", { level: 1, name: "Academic Excel Import" }),
    ).toBeVisible();

    const csvPayload = [
      "reg_no,cgpa,active_backlogs,total_backlogs,sem4_sgpa,10th_institution,10th_board,10th_percentage,12th_institution,12th_board,12th_percentage",
      "2400000012,8.94,0,1,9.05,DPS Jaipur,CBSE,94.2,DPS Jaipur,CBSE,90.1",
      "2499999999,8.50,0,0,8.60,DPS Jaipur,CBSE,90.0,DPS Jaipur,CBSE,85.0",
    ].join("\n");

    await page.locator('input[type="file"]').setInputFiles({
      name: `batch2028_${testInfo.project.name}.csv`,
      mimeType: "text/csv",
      buffer: Buffer.from(csvPayload),
    });

    await page.getByRole("button", { name: /Run dry-run preview/i }).click();
    await expect(page.getByText(/Dry-Run Preview:/i)).toBeVisible();
    await expect(
      page.getByText(/No student profile found for reg_no 2499999999/i).first(),
    ).toBeVisible();
    await expect(page.getByText("8.94").first()).toBeVisible();

    await captureIfRequested(page, testInfo.project.name, "admin-imports");
    await expectNoHorizontalOverflow(page);

    await waitForMotionToSettle(page);
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
      [],
    );

    await page.getByRole("button", { name: /Confirm & commit valid rows/i }).click();
    await expect(page.getByText(/Academic Records Committed/i)).toBeVisible();
    await expect(page.getByText(`batch2028_${testInfo.project.name}.csv`).first()).toBeVisible();
  });

  test("student directory supports server pagination, search, profile_verified filter, and inspection drawer", async ({
    page,
  }, testInfo) => {
    await loginAsTpo(page);
    await page.goto("/admin/students");
    await expect(
      page.getByRole("heading", { level: 1, name: "Student Directory" }),
    ).toBeVisible();
    await expect(page.getByText("Prince Sharma").first()).toBeVisible();

    await captureIfRequested(page, testInfo.project.name, "admin-students");
    await expectNoHorizontalOverflow(page);

    await waitForMotionToSettle(page);
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
      [],
    );

    // Server pagination to page 2
    await page.getByRole("button", { name: "Next page" }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.getByText("2400000021").first()).toBeVisible();

    // Filter by pending verification
    if ((page.viewportSize()?.width ?? 1280) >= 768) {
      await page.getByLabel("Filter by profile verification").selectOption("unverified");
    } else {
      await page.getByRole("button", { name: /Filters/i }).click();
      await page.getByLabel("Filter by profile verification").selectOption("unverified");
      await page.getByRole("button", { name: "Show results" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
    await expect(page).toHaveURL(/profile_verified=unverified/);
    await expect(page.getByText("Pending", { exact: true }).first()).toBeVisible();

    // Clear verification filter, then search by reg_no and inspect real academic fields + flag drawer
    if ((page.viewportSize()?.width ?? 1280) >= 768) {
      await page.getByRole("button", { name: /Clear filters/i }).click();
    } else {
      await page.getByRole("button", { name: /Filters/i }).click();
      await page.getByRole("button", { name: "Clear all" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
    await page.getByPlaceholder(/Search reg_no/i).fill("2400000015");
    await expect(page).toHaveURL(/q=2400000015/);
    await expect(page.getByText("Meera Iyer").first()).toBeVisible();

    if ((page.viewportSize()?.width ?? 1280) >= 768) {
      await page.getByRole("button", { name: /Inspect/i }).first().click();
    } else {
      await page.getByText("Meera Iyer").first().click();
    }
    await expect(page.getByText(/Prior Qualifications/i)).toBeVisible();
    await expect(page.getByText(/TPO Flag Controls/i)).toBeVisible();
    await page.getByLabel("Review comment").fill("Verified marksheet with ERP.");
    await page.getByRole("button", { name: "Save flag status" }).click();
    await expect(page.getByText(/Cleared flag|Flagged 2400000015/i)).toBeVisible();
  });
});
