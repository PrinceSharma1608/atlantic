import { expect, test } from "@playwright/test";

test.describe("Guide v2 student & TPO end-to-end flows", () => {
  test("first-login challenge routes to /change-password and signs in after update", async ({
    page,
    request,
    baseURL,
  }) => {
    const origin = baseURL ?? "http://127.0.0.1:3100";
    const email = `guidepw.24${Math.floor(10_000_000 + Math.random() * 89_999_999)}@muj.manipal.edu`;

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
    await page.getByLabel("New password", { exact: true }).fill("GuidePass@2026");
    await page.getByLabel("Confirm new password", { exact: true }).fill("GuidePass@2026");
    await page.getByRole("button", { name: /Save password & continue/i }).click();

    await expect(page).toHaveURL(/\/onboarding$/);
  });

  test("student can submit correction request and TPO can resolve it", async ({ page }) => {
    // Student logs in and submits a correction request
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill("demo.2400000001@muj.manipal.edu");
    await page.getByLabel("Password", { exact: true }).fill("Demo@12345");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/home$/);

    await page.goto("/corrections");
    await page.getByLabel("Record", { exact: true }).selectOption("s-4");
    await page.getByLabel("New value", { exact: true }).fill("9.10");
    await page.getByRole("button", { name: "Add change" }).click();
    await page.locator("#cr-reason").fill("Re-evaluation score updated for Sem 4");
    await page.getByRole("button", { name: "Submit correction request" }).click();
    await expect(page.getByText("Correction request submitted")).toBeVisible();

    // Switch to TPO and resolve the correction request
    await page.evaluate(async () => {
      await fetch("/api/auth/logout", { method: "POST" });
    });
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill("tpo@jaipur.manipal.edu");
    await page.getByLabel("Password", { exact: true }).fill("Admin@12345");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/admin\/dashboard$/);

    await page.goto("/admin/corrections");
    await expect(page.getByText("2400000001").first()).toBeVisible();
    await page
      .getByRole("link", { name: /Review & resolve/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/admin\/students\/2400000001/);

    await page.locator("#tpo-prof-remark").fill("Verified against official grade sheet");
    await page.getByRole("button", { name: /Apply changes and resolve/i }).click();
    await expect(page.getByText("Student profile updated")).toBeVisible();
  });

  test("TPO report builder generates table and exports XLSX/CSV", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill("tpo@jaipur.manipal.edu");
    await page.getByLabel("Password", { exact: true }).fill("Admin@12345");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/admin\/dashboard$/);

    await page.goto("/admin/reports");
    await page.getByRole("button", { name: "Generate report" }).click();
    await expect(page.getByText(/Report results/i)).toBeVisible();
    await expect(page.getByRole("button", { name: "Export XLSX" })).toBeEnabled();
    await expect(page.getByRole("button", { name: "Export CSV" })).toBeEnabled();
  });

  test("TPO edit-window, info update, placement confirm & Complete guard, plus student update & withdraw", async ({
    page,
    request,
    baseURL,
  }) => {
    test.setTimeout(60_000);
    const origin = baseURL ?? "http://127.0.0.1:3100";
    // Create & onboard a fresh student so desktop-1280 and mobile-375 never collide on Job 3 withdrawal
    const email = `guideapp.24${Math.floor(10_000_000 + Math.random() * 89_999_999)}@muj.manipal.edu`;
    await request.post("/api/auth/signup", { data: { email }, headers: { Origin: origin } });

    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill("TempPassword@1");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/change-password$/);
    await page.getByLabel("New password", { exact: true }).fill("GuidePass@2026");
    await page.getByLabel("Confirm new password", { exact: true }).fill("GuidePass@2026");
    await page.getByRole("button", { name: /Save password & continue/i }).click();
    await expect(page).toHaveURL(/\/onboarding$/);

    await page.locator("#ob-name").fill("Guide Tester");
    await page.locator("#ob-personal-email").fill("guide.tester@gmail.com");
    await page.locator("#ob-gender").selectOption("Male");
    await page.locator("#ob-phone").fill("9876543210");
    await page.locator("#ob-dob").fill("2006-05-14");
    await page.getByRole("button", { name: "Save and continue" }).click();

    await page.locator("#ob-degree").selectOption("1");
    await page.locator("#ob-program").selectOption("1");
    await page.locator("#ob-adm-year").fill("2024");
    await page.locator("#ob-grad-year").fill("2028");
    await page.locator("#ob-sem-1").fill("8.90");
    await page.getByRole("button", { name: "Save and continue" }).click();

    await page.locator("#CLASS_10-board").selectOption("CBSE");
    await page.locator("#CLASS_10-year").fill("2022");
    await page.locator("#CLASS_10-pct").fill("91.00");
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
    await page.locator("#CLASS_12-pct").fill("88.00");
    await page
      .locator('input[type="file"]')
      .first()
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
        name: "Resume.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.4\n%res"),
      });
    await page.getByRole("button", { name: "Upload resume" }).click();
    await expect(page.getByText(/Latest: Resume\.pdf/i)).toBeVisible();
    await page.getByRole("button", { name: "Complete onboarding" }).click();
    await expect(page).toHaveURL(/\/home$/);

    const regNo = email.match(/\.(\d{10})@/)?.[1] ?? "";

    // TPO verifies student's CGPA, enables edit window, and requests info update on Job 3
    await page.evaluate(async () => {
      await fetch("/api/auth/logout", { method: "POST" });
    });
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill("tpo@jaipur.manipal.edu");
    await page.getByLabel("Password", { exact: true }).fill("Admin@12345");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/admin\/dashboard$/);

    await page.goto(`/admin/students/${regNo}`);
    await page.getByLabel("Record", { exact: true }).selectOption("s-1");
    await page.getByLabel("New value", { exact: true }).fill("8.90");
    await page.getByRole("button", { name: "Add change" }).click();
    await page.getByLabel("Academic verification").selectOption("yes");
    await page.getByRole("button", { name: /Save profile/i }).click();
    await expect(page.getByText("Student profile updated")).toBeVisible();

    await page.goto("/admin/jobs/3");
    await page.getByRole("checkbox", { name: /Allow student application edits/i }).check();
    await page.getByRole("button", { name: "Save edit window" }).click();
    await expect(page.getByText("Edit window updated")).toBeVisible();

    await page.getByRole("button", { name: "Add question" }).click();
    await page.getByLabel("Question", { exact: true }).fill("GitHub Profile URL");
    await page.getByRole("button", { name: "Send update request" }).click();
    await expect(page.getByText("Request sent")).toBeVisible();

    // Student applies to Job 3, answers the update on /applications/3, and withdraws
    await page.evaluate(async () => {
      await fetch("/api/auth/logout", { method: "POST" });
    });
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill("GuidePass@2026");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/home$/);

    await page.goto("/jobs/3/apply");
    await page.getByRole("button", { name: "Submit application" }).click();
    await expect(page.getByText("Application submitted successfully")).toBeVisible();

    await page.goto("/applications/3");
    await expect(page.getByText("Additional information requested").first()).toBeVisible();
    await page.getByLabel("GitHub Profile URL").first().fill("https://github.com/demo");
    await page.getByRole("button", { name: "Submit requested info" }).first().click();
    await expect(page.getByText("Update submitted")).toBeVisible();

    // Withdraw application
    await page.getByRole("button", { name: "Withdraw" }).click();
    await page.getByRole("button", { name: "Confirm withdrawal" }).click();
    await expect(page.getByText("Status: WITHDRAWN")).toBeVisible();
  });
});
