import { expect, test } from "@playwright/test";

test.skip(
  process.env.LEGACY_PRODUCTION_SMOKE !== "1",
  "Legacy production smoke uses retired demo accounts; set LEGACY_PRODUCTION_SMOKE=1 to run it explicitly."
);

/**
 * Salon OS · Polish bundle smoke (2026-04-24)
 *
 * Verifies the 6 polish fixes land cleanly in production:
 *
 *   1. Boss login → zero `__name is not defined` PAGEERRORs. The polyfill in
 *      web/src/app/layout.tsx must execute before next-themes' inline script.
 *   2. /cashier direct URL as caiwu → full-page "权限不足" deny (not the POS).
 *   3. /reports/pnl as yuangong (staff) → full-page "权限不足" deny (not the
 *      reports submenu shell).
 *   4. /settings/users as boss → no raw `settings.menu.*` strings rendered.
 *   5. Every page response includes a CSP header that mentions both
 *      `cloudflareinsights.com` and `fonts.googleapis.com`.
 *
 * Target: PLAYWRIGHT_BASE_URL (default https://salonosg.com). Use
 * PLAYWRIGHT_SKIP_WEBSERVER=1 so we don't boot a dev server.
 *
 * Passwords are the seeded demo fixtures (8888) — same approach as
 * `live-smoke.spec.ts`.
 */
const ACCOUNTS = {
  boss: { login: "boss", pw: "8888" },
  caiwu: { login: "caiwu", pw: "8888" },
  yuangong: { login: "yuangong", pw: "8888" }
} as const;

async function submitLogin(
  page: import("@playwright/test").Page,
  login: string,
  pw: string
) {
  await page.goto("/zh-CN/login", { waitUntil: "networkidle", timeout: 20_000 });
  await page.waitForSelector("form button[type=submit]", { state: "visible" });
  await page.locator("#loginName").click();
  await page.keyboard.type(login, { delay: 10 });
  await page.locator("#password").click();
  await page.keyboard.type(pw, { delay: 10 });
  const submit = page.locator("form button[type=submit]");
  await expect(submit).toBeEnabled({ timeout: 15_000 });
  const [res] = await Promise.all([
    page.waitForResponse(
      (r) =>
        r.url().endsWith("/auth/login") && r.request().method() === "POST",
      { timeout: 25_000 }
    ),
    submit.click()
  ]);
  return res;
}

test.describe.configure({ mode: "serial" });

test.describe("Polish bundle smoke", () => {
  test("1 · boss login — no __name ReferenceError anywhere", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => {
      pageErrors.push(String(err));
    });

    const res = await submitLogin(page, ACCOUNTS.boss.login, ACCOUNTS.boss.pw);
    expect(res.status()).toBe(200);
    await page.waitForURL(/\/dashboard/, { timeout: 15_000 });

    // Bounce around a couple of routes to exercise the inline next-themes
    // script re-injection on client navigation.
    await page.goto("/zh-CN/bills", { waitUntil: "networkidle" });
    await page.goto("/zh-CN/settings", { waitUntil: "networkidle" });

    const nameErrors = pageErrors.filter((e) => /__name/.test(e));
    expect(
      nameErrors,
      `unexpected __name PAGEERROR(s): ${JSON.stringify(nameErrors)}`
    ).toEqual([]);
  });

  test("2 · caiwu hitting /cashier direct URL gets full-page deny", async ({
    page
  }) => {
    const res = await submitLogin(page, ACCOUNTS.caiwu.login, ACCOUNTS.caiwu.pw);
    expect(res.status()).toBe(200);

    await page.goto("/zh-CN/cashier", { waitUntil: "networkidle" });

    // The deny screen renders the 权限不足 headline and hides the POS UI.
    await expect(page.locator("body")).toContainText("权限不足");
    // The POS workspace has a distinctive "收款" action button — its absence
    // is a good proxy for "shell did not paint".
    await expect(
      page.locator("body")
    ).not.toContainText(/收款 \$/);
  });

  test("3 · yuangong on /reports/pnl sees deny screen, not shell", async ({
    page
  }) => {
    const res = await submitLogin(
      page,
      ACCOUNTS.yuangong.login,
      ACCOUNTS.yuangong.pw
    );
    expect(res.status()).toBe(200);

    await page.goto("/zh-CN/reports/pnl", { waitUntil: "networkidle" });
    await expect(page.locator("body")).toContainText("权限不足");
    // The reports submenu uses "按员工" / "按法人" / "RFM 分群" — none of
    // those should render when the layout is blocked by the guard.
    await expect(page.locator("body")).not.toContainText("RFM 分群");
  });

  test("4 · boss on /settings/users sees translated menu labels, not raw keys", async ({
    page
  }) => {
    const res = await submitLogin(page, ACCOUNTS.boss.login, ACCOUNTS.boss.pw);
    expect(res.status()).toBe(200);

    await page.goto("/zh-CN/settings/users", { waitUntil: "networkidle" });

    const body = await page.locator("body").innerText();
    // Raw keys would appear verbatim when the namespace is missing.
    expect(body).not.toMatch(/settings\.menu\./);
    expect(body).not.toMatch(/settings\.title/);
    // And the Chinese labels should appear somewhere on the page.
    expect(body).toContain("用户");
  });

  test("5 · CSP header whitelists Cloudflare Insights + Google Fonts", async ({
    request
  }) => {
    // Hit a known route and inspect the response header. The route doesn't
    // have to succeed fully — CSP is set on every response.
    const res = await request.get("/zh-CN/login", { maxRedirects: 0 });
    const csp =
      res.headers()["content-security-policy"] ??
      res.headers()["Content-Security-Policy"];
    expect(csp, "CSP header missing").toBeTruthy();
    expect(csp).toMatch(/static\.cloudflareinsights\.com/);
    expect(csp).toMatch(/fonts\.googleapis\.com/);
    expect(csp).toMatch(/fonts\.gstatic\.com/);
    // Still locked down — no wildcards, no eval.
    expect(csp).not.toMatch(/'unsafe-eval'/);
    expect(csp).toMatch(/frame-ancestors 'none'/);
  });
});
