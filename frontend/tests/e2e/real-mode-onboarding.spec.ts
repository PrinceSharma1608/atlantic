import { expect, test } from "@playwright/test";

test.describe("Real-mode onboarding without File Manager", () => {
  test.skip(
    process.env.NEXT_PUBLIC_FORCE_DISABLE_FILE_MANAGER !== "true",
    "Run with NEXT_PUBLIC_FORCE_DISABLE_FILE_MANAGER=true to simulate real-mode fileManager=false",
  );

  test("student with personal and academic data finishes onboarding without documents and lands on /home", async ({
    page,
    request,
    baseURL,
  }) => {
    const origin = baseURL ?? "http://127.0.0.1:3100";
    const email = `realob.24${Math.floor(10_000_000 + Math.random() * 89_999_999)}@muj.manipal.edu`;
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

    // Step 1: Personal
    await page.locator("#ob-name").fill("Real Mode Student");
    await page.locator("#ob-personal-email").fill("real.student@gmail.com");
    await page.locator("#ob-gender").selectOption("Female");
    await page.locator("#ob-phone").fill("9876543210");
    await page.locator("#ob-dob").fill("2006-05-14");
    await page.getByRole("button", { name: "Save and continue" }).click();

    // Step 2: Academic
    await page.locator("#ob-degree").selectOption("1");
    await page.locator("#ob-program").selectOption("1");
    await page.locator("#ob-adm-year").fill("2024");
    await page.locator("#ob-grad-year").fill("2028");
    await page.locator("#ob-sem-1").fill("8.90");
    await page.getByRole("button", { name: "Save and continue" }).click();

    // Step 3: Documents is optional when fileManager=false ("Document upload is coming soon")
    await expect(page.getByText("Document upload is coming soon")).toBeVisible();
    await page.getByRole("button", { name: "Complete onboarding" }).click();
    await expect(page).toHaveURL(/\/home$/);

    // Reloading /home or visiting /onboarding stays on /home without looping back
    await page.reload();
    await expect(page).toHaveURL(/\/home$/);
  });
});
