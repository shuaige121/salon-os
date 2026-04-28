import { expect, test, type Browser, type Page } from "@playwright/test";

test.skip(
  process.env.LOCAL_REAL_OPS !== "1",
  "Set LOCAL_REAL_OPS=1 and run against local web+api dev servers."
);

const LOCALE = "zh-CN";
const PASSWORD = "000000";

async function login(page: Page, loginName: string) {
  await page.goto(`/${LOCALE}/login`, { waitUntil: "load", timeout: 60_000 });
  await page.locator("#loginName").click();
  await page.keyboard.type(loginName, { delay: 5 });
  await page.locator("#password").click();
  await page.keyboard.type(PASSWORD, { delay: 5 });
  const submit = page.locator("form button[type=submit]");
  await expect(submit).toBeEnabled({ timeout: 15_000 });
  const [res] = await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes("/api/auth/login") && r.request().method() === "POST",
      { timeout: 30_000 }
    ),
    submit.click()
  ]);
  expect(res.status()).toBe(200);
  await page.waitForURL(new RegExp(`/${LOCALE}/dashboard`), { timeout: 30_000 });
}

async function newLoggedInPage(browser: Browser, loginName: string) {
  const context = await browser.newContext({
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000",
    geolocation: { latitude: 1.283, longitude: 103.851 },
    permissions: ["geolocation"]
  });
  const page = await context.newPage();
  await login(page, loginName);
  return { context, page };
}

test.describe.configure({ mode: "serial", timeout: 480_000 });

test("local real operations: member, POS sale, QR clock, anomaly review, all pages open", async ({
  browser,
  page
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(String(err)));

  await login(page, "owner");

  const memberName = `E2E Member ${Date.now()}`;
  await page.goto(`/${LOCALE}/members`, { waitUntil: "domcontentloaded" });
  const newMemberButton = page.getByRole("button", { name: /新建会员|New member/i });
  await expect(newMemberButton).toBeEnabled({ timeout: 30_000 });
  await page.waitForTimeout(500);
  await newMemberButton.click();
  await expect(page.getByRole("dialog")).toBeVisible({ timeout: 10_000 });
  await page.locator("#new-name").fill(memberName);
  await page.locator("#new-mobile").fill(`+659${Date.now().toString().slice(-7)}`);
  await page.locator("#new-note").fill("local real ops test");
  const [createMemberRes] = await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes("/api/customers") && r.request().method() === "POST",
      { timeout: 30_000 }
    ),
    page.getByRole("button", { name: /^创建$|^Create$/i }).click()
  ]);
  expect(createMemberRes.status()).toBe(201);
  await expect(page.locator("body")).toContainText(memberName, { timeout: 15_000 });

  await page.goto(`/${LOCALE}/cashier`, { waitUntil: "domcontentloaded" });
  const hairCutButton = page.locator("button").filter({ hasText: "Hair Cut" }).first();
  await expect(hairCutButton).toBeVisible({
    timeout: 30_000
  });
  await hairCutButton.click();
  await page.getByRole("button", { name: /分配服务员工|Pick/i }).click();
  await page.getByRole("button", { name: /Employee Lim|Cashier Lee|Manager Tan/ }).first().click();
  await page.getByRole("button", { name: /^确定$|^Confirm$/i }).click();
  await page.getByRole("button", { name: /收款|Pay/i }).click();
  await page.getByRole("tab", { name: /现金|Cash/i }).click();
  await page.getByLabel(/金额|Amount/i).fill("48.00");
  await page.getByRole("button", { name: /添加一笔|Add/i }).click();
  const [closeOrderRes] = await Promise.all([
    page.waitForResponse(
      (r) => /\/api\/orders\/[^/]+\/close$/.test(new URL(r.url()).pathname),
      { timeout: 30_000 }
    ),
    page.getByRole("button", { name: /确认收款|Confirm/i }).click()
  ]);
  expect(closeOrderRes.status()).toBe(200);
  const closeOrderBody = await closeOrderRes.json();
  const orderNo = closeOrderBody.order.order_no as string;
  expect(orderNo).toBeTruthy();
  await expect(page.locator("body")).toContainText(orderNo, { timeout: 15_000 });
  await page.getByRole("button", { name: /^关闭$/ }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const [qrRes] = await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes("/api/attendance/qr-ticket") && r.request().method() === "POST",
      { timeout: 30_000 }
    ),
    page.getByRole("button", { name: /员工打卡|Clock/i }).click()
  ]);
  expect(qrRes.status()).toBe(201);
  const qrBody = await qrRes.json();
  expect(qrBody.qr_payload).toContain("/m/clock?ticket=");
  await expect(page.locator("canvas")).toBeVisible();

  const ticketUrl = new URL(qrBody.qr_payload);
  const employee = await newLoggedInPage(browser, "employee");
  await employee.page.goto(`${ticketUrl.pathname}${ticketUrl.search}`, {
    waitUntil: "domcontentloaded",
    timeout: 60_000
  });
  await expect(employee.page.locator("body")).toContainText(/打卡成功|Clocked/i, {
    timeout: 30_000
  });
  await employee.context.close();

  await page.goto(`/${LOCALE}/staff/attendance`, { waitUntil: "domcontentloaded" });
  await expect(page.locator("body")).toContainText("打卡异常核查", { timeout: 30_000 });
  await expect(page.locator("body")).toContainText(/Employee Lim|新设备|缺少 GPS|GPS/i, {
    timeout: 30_000
  });

  const routes = currentRoutes(orderNo);
  for (const route of routes) {
    const res = await page.goto(route, { waitUntil: "domcontentloaded", timeout: 60_000 });
    expect(res?.status() ?? 200, route).toBeLessThan(500);
    const body = await page.locator("body").innerText({ timeout: 15_000 });
    expect(body, route).not.toMatch(/Unhandled Runtime Error|Application error|NEXT_NOT_FOUND/);
  }

  expect(pageErrors.filter((err) => !/ResizeObserver/.test(err))).toEqual([]);
});

function currentRoutes(orderNo: string) {
  return [
    "/",
    `/${LOCALE}`,
    `/${LOCALE}/403`,
    `/${LOCALE}/admin`,
    `/${LOCALE}/admin/coupons`,
    `/${LOCALE}/admin/coupons/issue`,
    `/${LOCALE}/admin/gifts`,
    `/${LOCALE}/admin/gifts/new`,
    `/${LOCALE}/admin/users`,
    `/${LOCALE}/approvals`,
    `/${LOCALE}/bills`,
    `/${LOCALE}/bills/${encodeURIComponent(orderNo)}`,
    `/${LOCALE}/c`,
    `/${LOCALE}/cashier`,
    `/${LOCALE}/cashier/new/apply-discount`,
    `/${LOCALE}/cashier/new/coupon-redeem`,
    `/${LOCALE}/cashier/new/gift-redeem`,
    `/${LOCALE}/change-password`,
    `/${LOCALE}/complaints`,
    `/${LOCALE}/complaints/CMP-2026-001`,
    `/${LOCALE}/complaints/categories`,
    `/${LOCALE}/complaints/sla`,
    `/${LOCALE}/dashboard`,
    `/${LOCALE}/demo`,
    `/${LOCALE}/inventory`,
    `/${LOCALE}/login`,
    `/${LOCALE}/m`,
    `/${LOCALE}/m/clock`,
    `/${LOCALE}/members`,
    `/${LOCALE}/members/cust_e2e`,
    `/${LOCALE}/notify`,
    `/${LOCALE}/reports`,
    `/${LOCALE}/reports/audit`,
    `/${LOCALE}/reports/compliance/cpf`,
    `/${LOCALE}/reports/compliance/ir8a`,
    `/${LOCALE}/reports/cpf`,
    `/${LOCALE}/reports/customers/balance`,
    `/${LOCALE}/reports/customers/overview`,
    `/${LOCALE}/reports/customers/retention`,
    `/${LOCALE}/reports/gst`,
    `/${LOCALE}/reports/gst/f5`,
    `/${LOCALE}/reports/ir8a`,
    `/${LOCALE}/reports/pnl`,
    `/${LOCALE}/reports/pnl/by-entity`,
    `/${LOCALE}/reports/pnl/by-store`,
    `/${LOCALE}/reports/pnl/entity`,
    `/${LOCALE}/reports/pnl/monthly`,
    `/${LOCALE}/reports/pnl/staff-detail`,
    `/${LOCALE}/reports/revenue`,
    `/${LOCALE}/reports/revenue/by-service`,
    `/${LOCALE}/reports/revenue/by-staff`,
    `/${LOCALE}/reports/revenue/by-store`,
    `/${LOCALE}/reports/revenue/daily`,
    `/${LOCALE}/reports/revenue/monthly`,
    `/${LOCALE}/reports/revenue/overview`,
    `/${LOCALE}/reports/revenue/payment-methods`,
    `/${LOCALE}/reports/revenue/topup`,
    `/${LOCALE}/reports/rfm`,
    `/${LOCALE}/reports/staff`,
    `/${LOCALE}/reports/staff/attendance`,
    `/${LOCALE}/reports/staff/commission`,
    `/${LOCALE}/reports/staff/payroll`,
    `/${LOCALE}/reports/staff/performance`,
    `/${LOCALE}/reports/store-pnl`,
    `/${LOCALE}/schemes`,
    `/${LOCALE}/schemes/card-type`,
    `/${LOCALE}/schemes/commission`,
    `/${LOCALE}/schemes/coupon`,
    `/${LOCALE}/schemes/gift`,
    `/${LOCALE}/schemes/integral`,
    `/${LOCALE}/schemes/times-card`,
    `/${LOCALE}/settings`,
    `/${LOCALE}/settings/brands`,
    `/${LOCALE}/settings/card-types`,
    `/${LOCALE}/settings/cost-guard`,
    `/${LOCALE}/settings/cpf`,
    `/${LOCALE}/settings/departments`,
    `/${LOCALE}/settings/discount-tiers`,
    `/${LOCALE}/settings/entities`,
    `/${LOCALE}/settings/gst`,
    `/${LOCALE}/settings/opening-hours`,
    `/${LOCALE}/settings/payment-methods`,
    `/${LOCALE}/settings/payroll`,
    `/${LOCALE}/settings/price-strategy`,
    `/${LOCALE}/settings/rates`,
    `/${LOCALE}/settings/roles`,
    `/${LOCALE}/settings/services`,
    `/${LOCALE}/settings/staff-costs`,
    `/${LOCALE}/settings/stores`,
    `/${LOCALE}/settings/thresholds`,
    `/${LOCALE}/settings/users`,
    `/${LOCALE}/share`,
    `/${LOCALE}/staff`,
    `/${LOCALE}/staff/staff_employee`,
    `/${LOCALE}/staff/attendance`,
    `/${LOCALE}/system-paused`,
    `/${LOCALE}/wa`,
    `/${LOCALE}/wa/broadcast`,
    `/${LOCALE}/wa/history`,
    `/${LOCALE}/wa/templates`
  ];
}
