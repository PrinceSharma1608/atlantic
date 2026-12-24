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

  await expect(page).toHaveURL(/\/change-password$/);
  await page.getByLabel("New password", { exact: true }).fill("StudentPass@2026");
  await page.getByLabel("Confirm new password", { exact: true }).fill("StudentPass@2026");
  await page.getByRole("button", { name: /Save password & continue/i }).click();

  await expect(page).toHaveURL(/\/onboarding$/);
  await page.locator("#ob-name").fill("Rohan Kapoor");
  await page.locator("#ob-personal-email").fill("rohan.kapoor@gmail.com");
  await page.locator("#ob-gender").selectOption("Male");
  await page.locator("#ob-phone").fill("9876543210");
  await page.getByLabel("Same as phone").check();
  await page.locator("#ob-dob").fill("2006-05-14");
  await page.getByRole("button", { name: "Save and continue" }).click();

  await page.locator("#ob-degree").selectOption("1");
  await page.locator("#ob-program").selectOption("1");
  await page.locator("#ob-adm-year").fill("2024");
  await page.locator("#ob-grad-year").fill("2028");
  await page.locator("#ob-sem-1").fill("8.60");
  await page.getByRole("button", { name: "Save and continue" }).click();

  await page.locator("#CLASS_10-board").selectOption("CBSE");
  await page.locator("#CLASS_10-year").fill("2022");
  await page.locator("#CLASS_10-pct").fill("92.00");
  await page
    .locator('input[type="file"]')
    .nth(0)
    .setInputFiles({
      name: "Class10.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%10"),
    });
  await page.getByRole("button", { name: "Save Class 10 qualification" }).click();
  await expect(page.getByText("Class 10 qualification uploaded and linked")).toBeVisible();

  await page.locator("#CLASS_12-board").selectOption("CBSE");
  await page.locator("#CLASS_12-year").fill("2024");
  await page.locator("#CLASS_12-pct").fill("89.00");
  await page
    .locator('input[type="file"]')
    .nth(0)
    .setInputFiles({
      name: "Class12.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%12"),
    });
  await page.getByRole("button", { name: "Save Class 12 qualification" }).click();
  await expect(page.getByText("Class 12 qualification uploaded and linked")).toBeVisible();

  await page
    .locator('input[type="file"]')
    .last()
    .setInputFiles({
      name: "Rohan_CV.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%CV"),
    });
  await page.getByRole("button", { name: "Upload resume" }).click();
  await expect(page.getByText(/Latest: Rohan_CV\.pdf/i)).toBeVisible();
  await page.getByRole("button", { name: "Complete onboarding" }).click();
  await expect(page).toHaveURL(/\/home$/);

  return email;
}

test.describe("Phase 2: Student Core", () => {
  test("home dashboard counts strictly match linked lists (/jobs?status=open and /applications)", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill("demo.2400000001@muj.manipal.edu");
    await page.getByLabel("Password", { exact: true }).fill("Demo@12345");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/home$/);

    const activeDrivesCard = page.locator('main a[href="/jobs?status=open"]');
    const applicationsCard = page.locator('main a[href="/applications"]').first();
    await expect(activeDrivesCard).toBeVisible();

    const activeDrivesCount = Number.parseInt(
      (await activeDrivesCard.locator("p").first().innerText()).trim(),
      10,
    );
    const applicationsCount = Number.parseInt(
      (await applicationsCard.locator("p").first().innerText()).trim(),
      10,
    );

    expect(activeDrivesCount).toBeGreaterThan(0);
    expect(applicationsCount).toBeGreaterThan(0);

    // Click Active Drives -> /jobs?status=open and assert count matches header
    await activeDrivesCard.click();
    await expect(page).toHaveURL(/\/jobs\?status=open$/);
    await expect(
      page.getByText(new RegExp(`^${activeDrivesCount} drives? matching`)),
    ).toBeVisible();

    // Navigate to /applications and assert count matches header
    await page.goto("/applications");
    await expect(
      page.getByText(new RegExp(`^${applicationsCount} total applications? tracked`)),
    ).toBeVisible();
  });

  test("jobs master-detail/mobile route, URL filters, and dynamic apply form", async ({
    page,
    request,
    baseURL,
  }, testInfo) => {
    const origin = baseURL ?? "http://127.0.0.1:3100";
    await createOnboardedStudent(request, page, origin, "jobsuser");

    await page.goto("/jobs");
    await expect(page.getByRole("heading", { level: 1, name: "Placement Drives" })).toBeVisible();
    await expect(page.getByText("Nimbus Data").first()).toBeVisible();
    await waitForMotionToSettle(page);

    // Verify no horizontal scroll and axe clean
    const scrollCheck = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(scrollCheck.scrollWidth).toBeLessThanOrEqual(scrollCheck.innerWidth);

    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
      [],
    );

    // Filter by Open status
    await page.getByRole("button", { name: /^Open \(/i }).click();
    await expect(page).toHaveURL(/status=open/);
    await expect(page.getByText("Nimbus Data").first()).toBeVisible();

    const isMasterDetail = (page.viewportSize()?.width ?? 1280) >= 1024;
    if (isMasterDetail) {
      await page
        .getByRole("button", { name: /Nimbus Data/i })
        .first()
        .click();
      await expect(page.getByRole("heading", { level: 2, name: "SDE Intern" })).toBeVisible();
      if (process.env.PW_SCREENSHOT_DIR) {
        await page.screenshot({
          path: `${process.env.PW_SCREENSHOT_DIR}/jobs-${testInfo.project.name}.png`,
        });
      }
    } else {
      if (process.env.PW_SCREENSHOT_DIR) {
        await page.screenshot({
          path: `${process.env.PW_SCREENSHOT_DIR}/jobs-${testInfo.project.name}.png`,
        });
      }
      await page
        .getByRole("link", { name: /Nimbus Data/i })
        .first()
        .click();
      await expect(page).toHaveURL(/\/jobs\/\d+$/);
      await expect(page.getByRole("heading", { level: 2, name: "SDE Intern" })).toBeVisible();
    }

    // Navigate to dynamic apply page
    await page
      .getByRole("link", { name: /Check eligibility & apply/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/jobs\/\d+\/apply$/);
    await expect(
      page.getByText(/Not eligible for this drive|Authoritative biodata values/i),
    ).toBeVisible();
  });

  test("profile read-only academics, correction request, resume lifecycle, and application withdraw", async ({
    page,
    request,
    baseURL,
  }) => {
    const origin = baseURL ?? "http://127.0.0.1:3100";
    await createOnboardedStudent(request, page, origin, "profuser");

    await page.goto("/profile");
    await expect(page.getByRole("heading", { level: 1, name: "Rohan Kapoor" })).toBeVisible();
    await expect(page.getByText("Official CGPA")).toBeVisible();
    await expect(page.getByText(/Qualifications & marksheets/i).first()).toBeVisible();
    await waitForMotionToSettle(page);

    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
      [],
    );

    // Request academic correction
    await page
      .getByRole("button", { name: /Request correction/i })
      .first()
      .click();
    await page.getByLabel("Record", { exact: true }).selectOption("s-4");
    await page.getByLabel("New value", { exact: true }).fill("8.75");
    await page.getByRole("button", { name: "Add change" }).click();
    await page.locator("#cr-reason").fill("Semester 4 was re-evaluated.");
    await page.getByRole("button", { name: "Submit correction request" }).click();
    await expect(page.getByText(/Correction request submitted/i)).toBeVisible();
    await page.goto("/profile");

    // Sprint 02 Resume upload + Coming soon download + delete (no warnings/primary)
    await page.getByRole("button", { name: /Upload resume/i }).click();
    await page.locator('input[type="file"]').setInputFiles({
      name: "Rohan_Updated.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%Resume"),
    });
    await page.getByRole("dialog").getByRole("button", { name: "Upload", exact: true }).click();
    await expect(page.getByText("Rohan_Updated.pdf")).toBeVisible();

    await page.getByRole("button", { name: "Delete Rohan_Updated.pdf" }).click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText("Rohan_Updated.pdf")).toHaveCount(0);

    // Applications: view stage timeline & withdraw
    await page.goto("/applications");
    await expect(page.getByRole("heading", { level: 1, name: "My Applications" })).toBeVisible();
    await expect(page.getByText("Acme Systems").first()).toBeVisible();

    if ((page.viewportSize()?.width ?? 1280) >= 768) {
      await page.getByRole("button", { name: "Withdraw" }).first().click();
    } else {
      await page.getByText("Acme Systems").first().click();
      await page.getByRole("button", { name: "Withdraw application" }).click();
    }
    await page.getByRole("button", { name: "Withdraw", exact: true }).click();
    await expect(page.getByText(/Application withdrawn/i)).toBeVisible();
  });
});
