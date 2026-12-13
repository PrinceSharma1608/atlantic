import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("Phase 0: AppShell & /dev/components", () => {
  test("renders cleanly with no horizontal scroll, valid touch targets, and axe AA clean in light and dark modes", async ({
    page,
  }, testInfo) => {
    await page.goto("/dev/components");
    await expect(page.getByRole("heading", { level: 1, name: "Component Gallery" })).toBeVisible();

    // Wait for entrance spring animations to settle before measuring layout/contrast
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll<HTMLElement>('[style*="opacity"]')).every(
        (el) => Number.parseFloat(getComputedStyle(el).opacity) >= 0.99,
      ),
    );

    // Verify no horizontal scroll at current viewport (including 360px & 375px)
    const scrollCheck = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(scrollCheck.scrollWidth).toBeLessThanOrEqual(scrollCheck.innerWidth);

    // On mobile viewports, verify BottomNav touch targets >= 44x44 px
    if (testInfo.project.name.startsWith("mobile")) {
      const mobileNavLinks = page.locator('nav[aria-label="Mobile navigation"] a');
      const count = await mobileNavLinks.count();
      expect(count).toBe(5);
      for (let i = 0; i < count; i++) {
        const box = await mobileNavLinks.nth(i).boundingBox();
        expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      }
    }

    // Light mode axe audit
    await page.evaluate(() => {
      document.documentElement.dataset.theme = "light";
    });
    if (
      process.env.PW_SCREENSHOT_DIR &&
      (testInfo.project.name === "desktop-1280" || testInfo.project.name === "mobile-375")
    ) {
      await page.screenshot({
        path: `${process.env.PW_SCREENSHOT_DIR}/${testInfo.project.name}-light.png`,
        fullPage: false,
      });
    }
    const lightAxe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    const lightSevere = lightAxe.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(lightSevere).toEqual([]);

    // Toggle to dark mode via UI button and verify persistence on reload
    await page.getByRole("button", { name: /Dark mode|Switch to dark mode/i }).first().click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.waitForTimeout(250);
    if (
      process.env.PW_SCREENSHOT_DIR &&
      (testInfo.project.name === "desktop-1280" || testInfo.project.name === "mobile-375")
    ) {
      await page.screenshot({
        path: `${process.env.PW_SCREENSHOT_DIR}/${testInfo.project.name}-dark.png`,
        fullPage: false,
      });
    }

    const darkAxe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    const darkSevere = darkAxe.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(darkSevere).toEqual([]);

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });

  test("honors reduced motion preference and enforces BFF health + proxy allowlist", async ({
    page,
    request,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/dev/components");
    await expect(page.getByRole("heading", { level: 1, name: "Component Gallery" })).toBeVisible();
    await expect(page.getByText("Ref: req_demo_4042")).toBeVisible();

    const health = await request.get("/api/health");
    expect(health.status()).toBe(200);
    expect(await health.json()).toEqual({ ok: true });

    const blockedProxy = await request.get("/api/proxy/etc/passwd");
    expect(blockedProxy.status()).toBe(404);
  });
});
