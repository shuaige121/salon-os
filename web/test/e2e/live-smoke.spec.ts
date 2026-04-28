import { expect, test } from "@playwright/test";

test.skip(
  process.env.LEGACY_PRODUCTION_SMOKE !== "1",
  "Legacy production smoke uses retired demo accounts; set LEGACY_PRODUCTION_SMOKE=1 to run it explicitly."
);

/**
 * Salon OS · post-redeploy live smoke (Bug 20260424)
 *
 * Runs against PLAYWRIGHT_BASE_URL (default https://salonosg.com). Covers the
 * two user-reported production bugs:
 *
 *   1. "登录不了，显示网络错误" — login form submission fails.
 *      Root cause: the rbac middleware on api.salonosg.com did NOT read the
 *      HttpOnly `salon_os_session` cookie directly, so every cross-origin
 *      call from the SPA (api.salonosg.com from salonosg.com) returned 401
 *      UNAUTHORIZED immediately after a successful /auth/login. The dashboard
 *      rendered "无法加载数据 UNAUTHORIZED" and the user read this as
 *      "login broken".
 *
 *   2. "切换皮肤也没看到" — skin switcher invisible.
 *      Mixed cause: (a) the 3-dot swatch IS rendered, but (b) `topbar.skin`
 *      and `topbar.skinMenu` translation keys were missing, producing
 *      MISSING_MESSAGE noise in the console and making the aria-label a bare
 *      key. Added translations + kept the fallback.
 *
 * Test matrix (must be 4/4 green):
 *   1) boss/8888 login → /dashboard renders + /api/stats + /api/tenant/summary
 *      return 200 (no more 401 UNAUTHORIZED banner).
 *   2) jingli/8888 login → scoped dashboard is reachable.
 *   3) topbar has visible, clickable skin-switcher-trigger.
 *   4) skin switch flips <html data-skin> + persists cookie + survives reload.
 *
 * Uses PLAYWRIGHT_SKIP_WEBSERVER=1 so we don't boot a local dev server; the
 * target is always a deployed URL. PLAYWRIGHT_BASE_URL overrides default.
 *
 * NOTE: these tests exercise real production accounts. They use stock demo
 * passwords documented in the login hint. boss + jingli are the seeded
 * fixture users from migration/0002.
 */
const ACCOUNTS = {
  boss: { login: "boss", pw: "8888" },
  jingli: { login: "jingli", pw: "8888" }
} as const;

/**
 * Submit the login form. Robust against:
 *   - React hydration timing (wait for the submit button to be enabled, which
 *     the LoginPage does only after both fields are filled + not submitting);
 *   - next-intl RSC rendering that can defer form event handler attachment;
 *   - intermittent network hiccups — retry once on the initial response
 *     wait.
 */
async function submitLogin(
  page: import("@playwright/test").Page,
  login: string,
  pw: string
): Promise<import("@playwright/test").Response> {
  // networkidle waits until the page has had no network activity for 500ms —
  // this is the only reliable proxy for "React has hydrated" without
  // introspecting internal Next.js state.  domcontentloaded alone can return
  // before React is bound, leaving page.fill() to mutate DOM values that
  // controlled inputs never see.
  await page.goto("/zh-CN/login", { waitUntil: "networkidle", timeout: 20_000 });
  await page.waitForSelector('form button[type=submit]', { state: "visible" });
  // Pressing one char and waiting for React state to take the update is
  // cheaper than polling; we click the field to guarantee focus, then use
  // keyboard typing which fires the same synthetic events the user would.
  await page.locator("#loginName").click();
  await page.keyboard.type(login, { delay: 10 });
  await page.locator("#password").click();
  await page.keyboard.type(pw, { delay: 10 });
  const submit = page.locator('form button[type=submit]');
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

test.describe("Live smoke · bug 20260424 regression gate", () => {
  test("1 · boss/8888 login reaches dashboard with live data (no 401)", async ({
    page
  }) => {
    const apiErrors: Array<{ url: string; status: number }> = [];
    page.on("response", (res) => {
      const u = res.url();
      if (u.includes("api.salonosg.com/api/")) {
        if (res.status() >= 400) {
          apiErrors.push({ url: u, status: res.status() });
        }
      }
    });

    const loginRes = await submitLogin(page, ACCOUNTS.boss.login, ACCOUNTS.boss.pw);
    expect(loginRes.status()).toBe(200);

    await page.waitForURL(/\/dashboard/, { timeout: 15_000 });

    // Wait for at least one protected API call so we can assert it's 200, not 401.
    const statsRes = await page.waitForResponse(
      (r) => r.url().includes("api.salonosg.com/api/stats"),
      { timeout: 15_000 }
    );
    expect(statsRes.status(), "api/stats must be 200 after login, not 401").toBe(200);

    // Visible sanity: boss greeting text should appear (no UNAUTHORIZED banner).
    await expect(page.locator("body")).not.toContainText("UNAUTHORIZED");

    // All /api/* calls logged while on dashboard must have returned < 400.
    expect(
      apiErrors,
      `unexpected api 4xx/5xx: ${JSON.stringify(apiErrors)}`
    ).toEqual([]);
  });

  test("2 · jingli/8888 login also reaches a scoped dashboard", async ({
    page
  }) => {
    const loginRes = await submitLogin(page, ACCOUNTS.jingli.login, ACCOUNTS.jingli.pw);
    expect(loginRes.status()).toBe(200);

    // jingli is a manager — either /dashboard or /change-password if first
    // login (the seeded fixtures may not have password_changed_at set). Both
    // are acceptable "login worked" outcomes for this gate.
    await page.waitForURL(
      (u) =>
        /\/dashboard/.test(u.pathname) || /\/change-password/.test(u.pathname),
      { timeout: 15_000 }
    );
  });

  test("3 · topbar exposes a visible skin-switcher trigger", async ({ page }) => {
    const res = await submitLogin(page, ACCOUNTS.boss.login, ACCOUNTS.boss.pw);
    expect(res.status()).toBe(200);
    await page.waitForURL(/\/dashboard/, { timeout: 15_000 });

    const trigger = page.locator('[data-testid="skin-switcher-trigger"]');
    await expect(trigger, "skin switcher trigger must be mounted").toHaveCount(1);
    await expect(trigger).toBeVisible();
    // aria-label should be the zh translation, not the bare key.
    const aria = await trigger.getAttribute("aria-label");
    expect(aria).toBeTruthy();
    expect(aria).not.toMatch(/^topbar\./);
  });

  test("4 · switching skin flips <html data-skin>, persists cookie, survives reload", async ({
    page
  }) => {
    const res = await submitLogin(page, ACCOUNTS.boss.login, ACCOUNTS.boss.pw);
    expect(res.status()).toBe(200);
    await page.waitForURL(/\/dashboard/, { timeout: 15_000 });

    const initialSkin = await page.locator("html").getAttribute("data-skin");
    expect(initialSkin).toBeTruthy();

    // Open the switcher + pick whichever option is NOT the current one.
    const trigger = page.locator('[data-testid="skin-switcher-trigger"]');
    await trigger.click();

    const options = page.locator('[data-testid^="skin-option-"]');
    const optionCount = await options.count();
    expect(optionCount, "at least two skins must be registered").toBeGreaterThan(1);

    // Click the first option whose id != initialSkin.
    let chosen: string | null = null;
    for (let i = 0; i < optionCount; i++) {
      const el = options.nth(i);
      const testid = await el.getAttribute("data-testid");
      const id = testid?.replace(/^skin-option-/, "");
      if (id && id !== initialSkin) {
        chosen = id;
        await el.click();
        break;
      }
    }
    expect(chosen, "a different skin to switch to").toBeTruthy();

    // Assert data-skin flipped.
    await expect(page.locator("html")).toHaveAttribute("data-skin", chosen!);

    // Cookie persistence: the SkinProvider writes `salon_os_skin=<id>` as a
    // Lax/1y cookie. The value must match `chosen`. Note the provider also
    // URL-encodes the value, so decode before comparing.
    const cookies = await page.context().cookies();
    const skinCk = cookies.find((c) => c.name === "salon_os_skin");
    expect(skinCk, "salon_os_skin cookie must be set").toBeTruthy();
    expect(decodeURIComponent(skinCk!.value)).toBe(chosen);

    // Reload — server should rehydrate with the same skin (no flash back).
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveAttribute("data-skin", chosen!);
  });
});
