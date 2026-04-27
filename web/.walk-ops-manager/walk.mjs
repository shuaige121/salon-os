// Manager persona walkthrough against LIVE https://salonosg.com
// Credentials: jingli / 8888 (store_id 1732148746041896961, Callista Studio)
// Output: /tmp/salon-os-recon/ops-manager/
//
// Usage:
//   node walk.mjs            # full run
//   node walk.mjs --step=N   # start at step N
//
// Findings collected into ./findings.json for final aggregation.

import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const OUT = '/tmp/salon-os-recon/ops-manager';
const BASE = 'https://salonosg.com';
const LOCALE = '/zh-CN';
const USER = 'jingli';
const PASS = '8888';

fs.mkdirSync(OUT, { recursive: true });

const findings = {
  login: {},
  dashboard: {},
  sidebar: {},
  members: {},
  bills: {},
  refund: {},
  cashier: {},
  approvals: {},
  reports: {},
  staff: {},
  adminDenied: {},
  skin: {},
  logout: {},
  networkErrors: [],
  consoleErrors: [],
  failedRequests: [],
  requests401: [],
  requests403: [],
  notes: [],
};

function log(msg) {
  const t = new Date().toISOString();
  const line = `[${t}] ${msg}`;
  console.log(line);
  fs.appendFileSync(path.join(OUT, 'walk.log'), line + '\n');
}

async function screenshot(page, name) {
  const p = path.join(OUT, name);
  try {
    await page.screenshot({ path: p, fullPage: true });
    log(`Screenshot: ${name}`);
  } catch (e) {
    log(`Screenshot failed ${name}: ${e.message}`);
  }
}

async function safeText(locator, timeout = 2000) {
  try {
    return (await locator.innerText({ timeout })).trim();
  } catch {
    return null;
  }
}

async function safeCount(locator) {
  try { return await locator.count(); } catch { return -1; }
}

async function main() {
  log('Launching chromium headless');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'zh-CN',
    ignoreHTTPSErrors: false,
  });
  const page = await context.newPage();

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      findings.consoleErrors.push({ text: msg.text(), url: page.url() });
    }
  });
  page.on('pageerror', (err) => {
    findings.consoleErrors.push({ text: 'pageerror: ' + err.message, url: page.url() });
  });
  page.on('requestfailed', (req) => {
    findings.failedRequests.push({ url: req.url(), reason: req.failure()?.errorText });
  });
  page.on('response', async (res) => {
    const s = res.status();
    const u = res.url();
    if (s === 401) findings.requests401.push(u);
    if (s === 403) findings.requests403.push(u);
    if (s >= 500) findings.networkErrors.push({ status: s, url: u });
  });

  try {
    // STEP 1: Login
    log('=== STEP 1: Login ===');
    await page.goto(`${BASE}${LOCALE}/login`, { waitUntil: 'networkidle', timeout: 30000 });
    await screenshot(page, '00-login.png');

    // Find username/password inputs. Try common selectors.
    const userInput = page.locator('input[name="username"], input[id*=username i], input[placeholder*=用户 i], input[placeholder*=account i], input[type="text"]').first();
    const passInput = page.locator('input[name="password"], input[type="password"]').first();

    await userInput.waitFor({ state: 'visible', timeout: 10000 });
    await userInput.fill(USER);
    await passInput.fill(PASS);

    const submitBtn = page.locator('button[type="submit"], button:has-text("登录"), button:has-text("Login"), button:has-text("登入")').first();
    const [navResp] = await Promise.all([
      page.waitForResponse(r => r.url().includes('/login') || r.url().includes('/auth'), { timeout: 15000 }).catch(() => null),
      submitBtn.click(),
    ]);

    // Wait for redirect to dashboard
    await page.waitForURL(/dashboard/, { timeout: 20000 }).catch(() => null);
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => null);

    findings.login = {
      finalUrl: page.url(),
      authLoginResponseStatus: navResp ? navResp.status() : 'no-match',
      success: /dashboard/.test(page.url()),
    };
    log(`Login result: ${JSON.stringify(findings.login)}`);
    await screenshot(page, '01-dashboard.png');

    // STEP 2: Dashboard KPI scope check
    log('=== STEP 2: Dashboard KPI scope ===');
    // Collect visible numeric KPIs
    const kpiCards = page.locator('[class*=card i], [class*=kpi i], [class*=stat i]');
    const cardCount = await safeCount(kpiCards);
    const texts = [];
    const cardLimit = Math.min(cardCount, 40);
    for (let i = 0; i < cardLimit; i++) {
      const t = await safeText(kpiCards.nth(i), 500);
      if (t) texts.push(t);
    }
    // Also snag big numbers anywhere
    const bigNumberText = await page.locator('body').innerText().catch(() => '');
    const numbers = [...(bigNumberText.matchAll(/[¥$S\$]?\s?\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?/g))].map(m => m[0]).slice(0, 30);

    findings.dashboard = {
      url: page.url(),
      kpiCardCount: cardCount,
      sampleCardTexts: texts.slice(0, 20),
      sampledNumbers: numbers.slice(0, 30),
      storeName: await safeText(page.locator('[class*=store i], [class*=shop i], header').first()),
      bodyExcerpt: bigNumberText.slice(0, 2000),
    };
    log(`Dashboard: ${cardCount} KPI cards, sampled ${numbers.length} numbers`);

    // STEP 3: Sidebar
    log('=== STEP 3: Sidebar ===');
    await screenshot(page, '02-sidebar.png');
    const sidebar = page.locator('aside, nav, [class*=sidebar i]').first();
    const menuItems = await page.locator('aside a, nav a, [class*=sidebar i] a').allInnerTexts().catch(() => []);
    const uniq = [...new Set(menuItems.map(s => s.trim()).filter(Boolean))];
    const hasAdmin = uniq.some(t => /admin/i.test(t) || /管理/i.test(t) && /后台|总控|平台/.test(t));
    const hasComplaints = uniq.some(t => /complaint/i.test(t) || /投诉/.test(t));
    findings.sidebar = {
      items: uniq,
      itemCount: uniq.length,
      hasAdminEntry: hasAdmin,
      hasComplaintsEntry: hasComplaints,
    };
    log(`Sidebar items (${uniq.length}): ${JSON.stringify(uniq)}`);

    // Capture all anchor hrefs too (sidebar navigation links)
    const anchorHrefs = await page.locator('a[href]').evaluateAll(els => els.map(e => ({ href: e.getAttribute('href'), text: e.textContent?.trim().slice(0, 40) }))).catch(() => []);
    const navLinks = anchorHrefs.filter(a => a.href && (a.href.startsWith('/zh-CN/') || a.href.startsWith('/en/')));
    findings.sidebar.navLinks = [...new Map(navLinks.map(a => [a.href, a])).values()].slice(0, 60);

    // STEP 4: Members
    log('=== STEP 4: Members ===');
    await page.goto(`${BASE}${LOCALE}/members`, { waitUntil: 'networkidle', timeout: 25000 }).catch(e => log('members nav err: ' + e.message));
    await page.waitForTimeout(1500);
    await screenshot(page, '03-members.png');

    // Try to detect total count
    const membersBody = await page.locator('body').innerText().catch(() => '');
    const totalMatch = membersBody.match(/(?:共|Total|total)\s*[:：]?\s*(\d[\d,\s]*)/i) || membersBody.match(/(\d[\d,]+)\s*(?:条|records|members|会员)/i);
    const rowCount = await safeCount(page.locator('table tbody tr, [role=row], [class*=member i][class*=item i]'));

    findings.members = {
      url: page.url(),
      status: page.url().includes('/members') ? 'reached' : 'redirected',
      tableRowCount: rowCount,
      totalHint: totalMatch ? totalMatch[1] : null,
      bodyExcerpt: membersBody.slice(0, 800),
    };
    log(`Members: rows=${rowCount} totalHint=${findings.members.totalHint}`);

    // Try search
    const searchBox = page.locator('input[placeholder*=搜索 i], input[placeholder*=search i], input[type=search]').first();
    if (await searchBox.count() > 0) {
      try {
        await searchBox.fill('张');
        await page.waitForTimeout(1500);
        findings.members.searchResultRows = await safeCount(page.locator('table tbody tr'));
      } catch (e) { findings.members.searchError = e.message; }
    }

    // Click first member row
    const firstRow = page.locator('table tbody tr, [role=row]').first();
    if (await firstRow.count() > 0) {
      try {
        await firstRow.click({ timeout: 5000 });
        await page.waitForTimeout(2000);
        findings.members.detailUrl = page.url();
        await screenshot(page, '03b-member-detail.png');
      } catch (e) { findings.members.detailErr = e.message; }
    }

    // STEP 5: Orders/Bills
    log('=== STEP 5: Bills ===');
    await page.goto(`${BASE}${LOCALE}/bills`, { waitUntil: 'networkidle', timeout: 25000 }).catch(e => log('bills nav err: ' + e.message));
    await page.waitForTimeout(1500);
    const billsBody = await page.locator('body').innerText().catch(() => '');
    const billRowCount = await safeCount(page.locator('table tbody tr'));
    findings.bills = {
      url: page.url(),
      rowCount: billRowCount,
      bodyExcerpt: billsBody.slice(0, 600),
    };
    log(`Bills: rows=${billRowCount}`);

    // Click first bill for detail
    const firstBill = page.locator('table tbody tr').first();
    if (await firstBill.count() > 0) {
      try {
        await firstBill.click({ timeout: 5000 });
        await page.waitForTimeout(2500);
        findings.bills.detailUrl = page.url();
        await screenshot(page, '04-bill-detail.png');

        // Look for refund button
        const refundBtn = page.locator('button:has-text("退款"), button:has-text("Refund"), button:has-text("退"), button[class*=refund i]').first();
        findings.refund.refundBtnVisible = await refundBtn.isVisible().catch(() => false);
        log(`Refund button visible: ${findings.refund.refundBtnVisible}`);

        if (findings.refund.refundBtnVisible) {
          try {
            await refundBtn.click({ timeout: 3000 });
            await page.waitForTimeout(1500);
            await screenshot(page, '05-refund-dialog.png');

            // Check dialog fields
            const dlg = page.locator('[role=dialog], dialog, .modal, [class*=dialog i], [class*=modal i]').first();
            const dlgText = await safeText(dlg, 2000) || '';
            findings.refund.dialogExcerpt = dlgText.slice(0, 1000);

            const reasonDropdown = page.locator('select, [role=combobox], [class*=select i]').first();
            findings.refund.hasReasonDropdown = await reasonDropdown.isVisible().catch(() => false);

            const amountInput = page.locator('input[type=number], input[placeholder*=金额 i], input[placeholder*=amount i]').first();
            findings.refund.hasAmountField = await amountInput.isVisible().catch(() => false);

            const approverInput = page.locator('input[placeholder*=审批 i], input[placeholder*=approver i], input[placeholder*=批准 i]').first();
            findings.refund.hasApproverField = await approverInput.isVisible().catch(() => false);

            // Cancel (close) without submitting
            const cancelBtn = page.locator('button:has-text("取消"), button:has-text("Cancel"), [aria-label=Close]').first();
            if (await cancelBtn.count() > 0) {
              await cancelBtn.click({ timeout: 3000 }).catch(() => {});
            } else {
              await page.keyboard.press('Escape');
            }
          } catch (e) { findings.refund.dialogErr = e.message; }
        } else {
          await screenshot(page, '05-refund-dialog.png');
        }
      } catch (e) {
        findings.bills.detailErr = e.message;
        await screenshot(page, '04-bill-detail.png');
      }
    } else {
      await screenshot(page, '04-bill-detail.png');
      await screenshot(page, '05-refund-dialog.png');
    }

    // STEP 6: Cashier
    log('=== STEP 6: Cashier ===');
    await page.goto(`${BASE}${LOCALE}/cashier`, { waitUntil: 'networkidle', timeout: 25000 }).catch(e => log('cashier nav err: ' + e.message));
    await page.waitForTimeout(2500);
    await screenshot(page, '06-cashier.png');
    const cashierBody = await page.locator('body').innerText().catch(() => '');
    findings.cashier = {
      url: page.url(),
      bodyExcerpt: cashierBody.slice(0, 1500),
      hasMockBadge: /mock|模拟|fixture|placeholder/i.test(cashierBody),
      hasCustomerSearch: await page.locator('input[placeholder*=客户 i], input[placeholder*=会员 i], input[placeholder*=customer i]').count() > 0,
      hasServicePicker: await page.locator('[class*=service i], button:has-text("添加服务"), button:has-text("Add")').count() > 0,
    };
    log(`Cashier url=${page.url()} mockHint=${findings.cashier.hasMockBadge}`);

    // Try a discount interaction (heuristic only — may be mocked)
    try {
      const discountField = page.locator('input[placeholder*=折扣 i], input[placeholder*=discount i], input[placeholder*=优惠 i]').first();
      if (await discountField.count() > 0 && await discountField.isVisible()) {
        await discountField.fill('30');
        await page.waitForTimeout(1200);
        await screenshot(page, '07-discount-applied.png');
        const bodyAfter = await page.locator('body').innerText().catch(() => '');
        findings.cashier.discountResultExcerpt = bodyAfter.slice(0, 600);
      } else {
        await screenshot(page, '07-discount-applied.png');
        findings.cashier.discountNote = 'No discount field visible';
      }
    } catch (e) {
      findings.cashier.discountErr = e.message;
      await screenshot(page, '07-discount-applied.png');
    }

    // STEP 7: Approvals inbox
    log('=== STEP 7: Approvals ===');
    await page.goto(`${BASE}${LOCALE}/approvals`, { waitUntil: 'networkidle', timeout: 25000 }).catch(e => log('approvals nav err: ' + e.message));
    await page.waitForTimeout(1800);
    await screenshot(page, '08-approvals.png');
    const appBody = await page.locator('body').innerText().catch(() => '');
    findings.approvals = {
      url: page.url(),
      bodyExcerpt: appBody.slice(0, 1200),
      rowCount: await safeCount(page.locator('table tbody tr, [role=row]')),
      pendingHint: (appBody.match(/pending|待审批|待处理/gi) || []).length,
    };
    log(`Approvals: rows=${findings.approvals.rowCount}`);

    // STEP 8: Reports
    log('=== STEP 8: Reports ===');
    const reportPaths = [
      '/reports/revenue/overview',
      '/reports/pnl',
      '/reports/staff/performance',
    ];
    findings.reports.pages = [];
    for (const rp of reportPaths) {
      try {
        await page.goto(`${BASE}${LOCALE}${rp}`, { waitUntil: 'networkidle', timeout: 25000 });
        await page.waitForTimeout(1500);
        const body = await page.locator('body').innerText().catch(() => '');
        findings.reports.pages.push({
          path: rp,
          finalUrl: page.url(),
          status: page.url().endsWith(rp) ? 'reached' : 'redirected',
          excerpt: body.slice(0, 500),
          numbers: [...(body.matchAll(/[¥$]?\s?\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?/g))].map(m => m[0]).slice(0, 15),
        });
      } catch (e) {
        findings.reports.pages.push({ path: rp, error: e.message });
      }
    }
    // Screenshot the first (revenue)
    await page.goto(`${BASE}${LOCALE}/reports/revenue/overview`, { waitUntil: 'networkidle', timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1000);
    await screenshot(page, '09-reports.png');

    // STEP 9: Staff
    log('=== STEP 9: Staff ===');
    await page.goto(`${BASE}${LOCALE}/staff`, { waitUntil: 'networkidle', timeout: 25000 }).catch(e => log('staff nav err: ' + e.message));
    await page.waitForTimeout(1500);
    await screenshot(page, '10-staff.png');
    const staffBody = await page.locator('body').innerText().catch(() => '');
    findings.staff = {
      url: page.url(),
      rowCount: await safeCount(page.locator('table tbody tr, [role=row]')),
      bodyExcerpt: staffBody.slice(0, 1200),
      hasTongtong: /tongtong|通通/i.test(staffBody),
      hasKelly: /kelly/i.test(staffBody),
      hasIrene: /irene/i.test(staffBody),
    };
    log(`Staff: rows=${findings.staff.rowCount}`);

    // STEP 10: Admin denied
    log('=== STEP 10: Admin denial ===');
    findings.adminDenied.tests = [];
    const deniedPaths = ['/admin/coupons', '/admin', '/admin/users'];
    for (const dp of deniedPaths) {
      try {
        await page.goto(`${BASE}${LOCALE}${dp}`, { waitUntil: 'networkidle', timeout: 20000 });
        await page.waitForTimeout(1200);
        const body = await page.locator('body').innerText().catch(() => '');
        findings.adminDenied.tests.push({
          path: dp,
          finalUrl: page.url(),
          excerpt: body.slice(0, 400),
          redirected: page.url() !== `${BASE}${LOCALE}${dp}`,
        });
      } catch (e) {
        findings.adminDenied.tests.push({ path: dp, error: e.message });
      }
    }
    await screenshot(page, '11-admin-denied.png');

    // API probe from devtools
    try {
      const apiRes = await page.evaluate(async () => {
        const r = await fetch('/api/users', { method: 'GET', credentials: 'include' });
        return { status: r.status, text: (await r.text()).slice(0, 300) };
      });
      findings.adminDenied.apiUsersProbe = apiRes;
    } catch (e) {
      findings.adminDenied.apiUsersProbe = { error: e.message };
    }

    // STEP 11: Skin switcher
    log('=== STEP 11: Skin switcher ===');
    await page.goto(`${BASE}${LOCALE}/dashboard`, { waitUntil: 'networkidle', timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1500);
    findings.skin.attempts = [];
    // Look for skin toggle in header / settings
    const skinBtn = page.locator('button:has-text("皮肤"), button:has-text("Skin"), button:has-text("主题"), button:has-text("Theme"), button[aria-label*=skin i], button[aria-label*=theme i]').first();
    if (await skinBtn.count() > 0 && await skinBtn.isVisible().catch(() => false)) {
      try {
        await skinBtn.click({ timeout: 3000 });
        await page.waitForTimeout(1000);
        const options = await page.locator('[role=menuitem], [role=option], button').allInnerTexts().catch(() => []);
        findings.skin.menuOptions = options.slice(0, 20);
      } catch (e) { findings.skin.menuErr = e.message; }
    } else {
      findings.skin.note = 'No explicit skin switcher button found in header';
    }
    // Try URL-based skins
    const skins = ['default', 'pink', 'lavender', 'mint', 'dark'];
    for (const s of skins) {
      try {
        await page.goto(`${BASE}${LOCALE}/dashboard?skin=${s}`, { waitUntil: 'networkidle', timeout: 15000 });
        await page.waitForTimeout(600);
        const classes = await page.locator('html, body').first().getAttribute('class').catch(() => '');
        const dataTheme = await page.locator('html').first().getAttribute('data-theme').catch(() => '');
        findings.skin.attempts.push({ skin: s, htmlClass: (classes || '').slice(0, 200), dataTheme });
        await screenshot(page, `12-skin-${s}.png`);
      } catch (e) {
        findings.skin.attempts.push({ skin: s, error: e.message });
      }
    }

    // STEP 12: Logout
    log('=== STEP 12: Logout ===');
    await page.goto(`${BASE}${LOCALE}/dashboard`, { waitUntil: 'networkidle', timeout: 15000 }).catch(() => {});
    const logoutBtn = page.locator('button:has-text("退出"), button:has-text("Logout"), button:has-text("登出"), a:has-text("退出"), a:has-text("Logout")').first();
    if (await logoutBtn.count() > 0) {
      try {
        await logoutBtn.click({ timeout: 3000 });
        await page.waitForTimeout(2000);
        findings.logout = { urlAfter: page.url(), success: /login/.test(page.url()) };
      } catch (e) {
        findings.logout = { error: e.message };
      }
    } else {
      // Try avatar menu → logout
      const avatar = page.locator('header button, [class*=avatar i]').last();
      if (await avatar.count() > 0) {
        try {
          await avatar.click({ timeout: 3000 });
          await page.waitForTimeout(800);
          const innerLogout = page.locator('[role=menuitem]:has-text("退出"), [role=menuitem]:has-text("Logout"), [role=menuitem]:has-text("登出")').first();
          if (await innerLogout.count() > 0) {
            await innerLogout.click();
            await page.waitForTimeout(1500);
            findings.logout = { urlAfter: page.url(), success: /login/.test(page.url()), via: 'avatar menu' };
          } else {
            findings.logout = { note: 'avatar menu opened but no logout item' };
          }
        } catch (e) {
          findings.logout = { error: e.message, note: 'avatar click failed' };
        }
      } else {
        findings.logout = { note: 'no logout button found' };
      }
    }
    await screenshot(page, '13-logout.png');

  } catch (err) {
    log(`FATAL: ${err.stack || err.message}`);
    findings.notes.push('fatal: ' + err.message);
  } finally {
    fs.writeFileSync(path.join(OUT, 'findings.json'), JSON.stringify(findings, null, 2));
    log(`Wrote findings.json`);
    await browser.close();
  }
}

main().catch(e => {
  log('Top-level error: ' + e.stack);
  process.exitCode = 1;
});
