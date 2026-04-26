import { expect, test } from "@playwright/test";

/**
 * Salon OS · login page smoke test (T1 scaffold)
 *
 * Purpose: prove Playwright is wired up. Loads /login via the default
 * locale (next-intl adds a prefix like /en or /zh), asserts that the
 * page responds and the document has a non-empty <title>.
 *
 * Wave 2 (C8-A/C8-B login flow) should replace this with a real form
 * interaction once fixture auth goes away.
 */
test("login page loads and has a title", async ({ page }) => {
  // next-intl may redirect `/login` → `/<locale>/login`. Follow it.
  const response = await page.goto("/login", { waitUntil: "domcontentloaded" });

  // Some dev configs return 200 (client render) and some 307/308 (locale redirect).
  // Playwright follows redirects transparently, so .goto returns the final response.
  expect(response).not.toBeNull();
  expect(response!.status()).toBeLessThan(400);

  const title = await page.title();
  expect(title.length).toBeGreaterThan(0);
});
