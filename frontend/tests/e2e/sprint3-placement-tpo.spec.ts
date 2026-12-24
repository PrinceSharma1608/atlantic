import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

function randomStudentEmail(prefix: string): string {
  const digits = Math.floor(10_000_000 + Math.random() * 89_999_999);
  return `${prefix}.24${digits}@muj.manipal.edu`;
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
  await page.locator("#ob-name").fill("Ananya Mehta");
  await page.locator("#ob-personal-email").fill("ananya@gmail.com");
  await page.locator("#ob-gender").selectOption("Female");
  await page.locator("#ob-phone").fill("9876543210");
  await page.locator("#ob-dob").fill("2006-04-12");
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
      name: "Ananya_CV.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%CV"),
    });
  await page.getByRole("button", { name: "Upload resume" }).click();
  await expect(page.getByText(/Latest: Ananya_CV\.pdf/i)).toBeVisible();
  await page.getByRole("button", { name: "Complete onboarding" }).click();
  await expect(page).toHaveURL(/\/home$/);

  const regNoMatch = email.match(/\.(\d{10})@/);
  return { email, regNo: regNoMatch?.[1] ?? "" };
}

test.describe("Sprint 03 Placement & TPO Flows", () => {
  test("TPO creates draft job, publishes it, student applies (eligible, duplicate, 403 ineligible), and TPO shortlists with confirmation", async ({
    page,
    request,
    baseURL,
  }) => {
    test.setTimeout(60_000);
    const origin = baseURL ?? "http://127.0.0.1:3100";

    // 1. TPO logs in, creates a draft job, and publishes it
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill("tpo@jaipur.manipal.edu");
    await page.getByLabel("Password", { exact: true }).fill("Admin@12345");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/admin\/dashboard$/);

    await page.goto("/admin/jobs/new");
    await page.locator("#tpo-company").fill("Vertex Cloud");
    await page.locator("#tpo-title").fill("Platform Intern");
    await page.locator("#tpo-ctc").fill("1800000");
    await expect(page.getByText("₹18.00 LPA")).toBeVisible();
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page).toHaveURL(/\/admin\/jobs$/);
    await expect(page.getByText("Vertex Cloud · Platform Intern").first()).toBeVisible();

    // Extract newly created jobId from its "Applicants & Manage" link
    const firstManageHref = await page
      .getByRole("link", { name: /Applicants & Manage/i })
      .first()
      .getAttribute("href");
    const createdJobId = Number(firstManageHref?.split("/").pop() ?? "0");
    expect(createdJobId).toBeGreaterThan(0);

    // Publish the created draft
    await page.getByRole("button", { name: "Publish" }).first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page
      .getByRole("dialog")
      .locator('input[type="datetime-local"]')
      .first()
      .fill("2025-01-01T09:00");
    await page
      .getByRole("dialog")
      .locator('input[type="datetime-local"]')
      .last()
      .fill("2090-01-01T09:00");
    await page.getByRole("button", { name: "Confirm publish" }).click();
    await expect(page.getByText("Job published")).toBeVisible();

    // Log out TPO in browser context
    await page.context().clearCookies();

    // 2. Fresh student signs in & tests eligible apply, duplicate revisit, and 403 ineligible
    await createOnboardedStudent(request, page, origin, "applyflow");

    // Eligible apply on the newly published job
    await page.goto(`/jobs/${createdJobId}/apply`);
    await expect(
      page.getByRole("heading", { name: /Vertex Cloud · Platform Intern/i }),
    ).toBeVisible();
    await expect(page.locator("#apply-field-name")).toBeDisabled();
    await page.locator("#apply-field-cgpa").fill("8.90");
    await page.getByRole("button", { name: "Submit application" }).click();
    await expect(page.getByText("Application submitted successfully")).toBeVisible();

    // Duplicate revisit shows already applied with submit button removed
    await page.goto(`/jobs/${createdJobId}/apply`);
    await expect(page.getByText(/You have already applied to this drive/i)).toBeVisible();
    await expect(page.getByRole("button", { name: "Submit application" })).toHaveCount(0);

    // Ineligible job (#2 Northstar AI, min CGPA 9.5) renders 403 reasons[] without expiring session
    await page.goto("/jobs/2/apply");
    await expect(page.getByText("Not eligible for this drive")).toBeVisible();
    await expect(page.getByText(/Minimum CGPA required: 9\.5/i)).toBeVisible();
    await expect(page).toHaveURL(/\/jobs\/2\/apply$/);

    // 3. Log back in as TPO and shortlist this student with reject_remaining confirmation
    await page.context().clearCookies();
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill("tpo@jaipur.manipal.edu");
    await page.getByLabel("Password", { exact: true }).fill("Admin@12345");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/admin\/dashboard$/);

    await page.goto(`/admin/jobs/${createdJobId}`);
    await expect(page.getByText("Ananya Mehta").first()).toBeVisible();
    await page.locator('tbody input[type="checkbox"]').first().check();
    await page.locator("#bulk-round").fill("10");
    await page.getByLabel("Reject remaining in source stage").check();
    await page.getByRole("button", { name: "Publish results" }).click();

    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByText(/Reject remaining candidates in source stage\?/i)).toBeVisible();
    await page.getByRole("button", { name: "Confirm & publish" }).click();
    await expect(page.getByText(/1 updated to SHORTLISTED/i)).toBeVisible();
  });
});
