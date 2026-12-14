import { expect, test } from "@playwright/test";

function randomStudentEmail(prefix: string): string {
  const digits = Math.floor(10_000_000 + Math.random() * 89_999_999);
  return `${prefix}.24${digits}@muj.manipal.edu`;
}

test.describe("Sprint 02 Biodata & Rebrand", () => {
  test("populated fields lock, masked Aadhaar is never resubmitted, SGPA fills while existing grades stay locked, and verified qualification delete is blocked", async ({
    page,
  }, testInfo) => {
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill("demo.2400000001@muj.manipal.edu");
    await page.getByLabel("Password", { exact: true }).fill("Demo@12345");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/home$/);

    await page.goto("/profile");
    await expect(page.getByRole("heading", { level: 1, name: "Prince Sharma" })).toBeVisible();

    if (
      process.env.PW_SCREENSHOT_DIR &&
      (testInfo.project.name === "desktop-1280" || testInfo.project.name === "mobile-375")
    ) {
      await page.screenshot({
        path: `${process.env.PW_SCREENSHOT_DIR}/sprint2-profile-${testInfo.project.name}.png`,
        fullPage: false,
      });
    }

    // Populated fields are disabled with lock tooltip
    const nameInput = page.locator("#pf-name");
    await expect(nameInput).toBeDisabled();
    await expect(nameInput).toHaveAttribute(
      "title",
      "Set already. Contact the placement cell to correct.",
    );

    // Masked Aadhaar is displayed read-only and disabled
    const aadhaarInput = page.locator("#pf-aadhaar");
    await expect(aadhaarInput).toBeDisabled();
    await expect(aadhaarInput).toHaveValue(/^X+\d{4}$/);

    // No-op save shows "Nothing new to save" and never submits masked Aadhaar
    let personalPosts = 0;
    page.on("request", (req) => {
      if (req.method() === "POST" && req.url().includes("/api/proxy/biodata/personal")) {
        personalPosts += 1;
      }
    });
    await page.getByRole("button", { name: "Save personal details" }).click();
    await expect(page.getByText("Nothing new to save")).toBeVisible();
    expect(personalPosts).toBe(0);

    // Existing Sem 1 SGPA is locked; next empty semester slot is editable
    await expect(page.locator("#pf-sem-1")).toBeDisabled();
    const openSemInput = page.locator('[id^="pf-sem-"]:not([disabled])').first();
    await expect(openSemInput).toBeEnabled();
    const openSemId = await openSemInput.getAttribute("id");
    await openSemInput.fill("9.15");
    await page.getByRole("button", { name: "Save academic details" }).click();
    await expect(page.getByText("Academic details saved")).toBeVisible();
    await expect(page.locator(`#${openSemId}`)).toBeDisabled();
    await expect(page.locator(`#${openSemId}`)).toHaveValue("9.15");

    // Verified qualification delete button is disabled
    const class10Delete = page
      .locator("#qualifications")
      .getByRole("button", { name: "Delete" })
      .first();
    await expect(class10Delete).toBeDisabled();

    // Creating a new qualification requires a document in File Manager mock mode
    await page.getByRole("button", { name: "Add qualification" }).click();
    await page.getByRole("button", { name: "Save qualification" }).click();
    await expect(page.getByText("Attach at least one supporting document")).toBeVisible();

    await page.locator("#qual-board").fill("Coursera");
    await page.locator("#qual-pass").fill("2026");
    await page.locator("#qual-pct").fill("95.00");
    await page.getByRole("dialog").locator('input[type="file"]').setInputFiles({
      name: "cert.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%Cert"),
    });
    await page.getByRole("button", { name: "Save qualification" }).click();
    await expect(page.getByText("Qualification added")).toBeVisible();
  });

  test("onboarding resumes at the first incomplete step derived from biodata", async ({
    page,
    request,
    baseURL,
  }, testInfo) => {
    const origin = baseURL ?? "http://127.0.0.1:3100";
    const email = randomStudentEmail("resumeob");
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
    await expect(page.getByRole("heading", { name: "Complete your Atlantic profile" })).toBeVisible();

    if (
      process.env.PW_SCREENSHOT_DIR &&
      (testInfo.project.name === "desktop-1280" || testInfo.project.name === "mobile-375")
    ) {
      await page.screenshot({
        path: `${process.env.PW_SCREENSHOT_DIR}/sprint2-onboarding-${testInfo.project.name}.png`,
        fullPage: false,
      });
    }

    // Complete Step 1 (Personal)
    await page.locator("#ob-name").fill("Neha Verma");
    await page.locator("#ob-personal-email").fill("neha@gmail.com");
    await page.locator("#ob-gender").selectOption("Female");
    await page.locator("#ob-phone").fill("9876543211");
    await page.locator("#ob-dob").fill("2006-03-22");
    await page.getByRole("button", { name: "Save and continue" }).click();

    // Now on Step 2 (Academic). Reload page and confirm it resumes at Step 2!
    await expect(page.locator("#ob-degree")).toBeVisible();
    await page.reload();
    await expect(page.locator("#ob-degree")).toBeVisible();
  });
});
