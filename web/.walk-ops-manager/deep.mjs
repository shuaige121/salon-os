// Deeper probe: dashboard KPI text, refund dialog interaction, staff details,
// member detail navigation, compare reports revenue to dashboard.
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const OUT = '/tmp/salon-os-recon/ops-manager';
const BASE = 'https://salonosg.com';
const LOCALE = '/zh-CN';

function log(msg) {
  const t = new Date().toISOString();
  const line = `[${t}] ${msg}`;
  console.log(line);
  fs.appendFileSync(path.join(OUT, 'deep.log'), line + '\n');
}

const out = {};

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' });
  const page = await ctx.newPage();

  // collect /api responses
  const apiResponses = [];
  page.on('response', async (r) => {
    const u = r.url();
    if (u.includes('/api/') || u.includes('api.salonosg.com')) {
      let body = '';
      try { body = (await r.text()).slice(0, 800); } catch {}
      apiResponses.push({ url: u, status: r.status(), body });
    }
  });

  await page.goto(`${BASE}${LOCALE}/login`, { waitUntil: 'networkidle' });
  await page.locator('input[name="username"], input[type=text]').first().fill('jingli');
  await page.locator('input[type=password]').first().fill('8888');
  await page.locator('button[type=submit], button:has-text("登录")').first().click();
  await page.waitForURL(/dashboard/, { timeout: 20000 });
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(2500);

  // Full dashboard text
  const dashHtml = await page.content();
  const dashText = await page.locator('body').innerText();
  out.dashboardFullText = dashText;
  fs.writeFileSync(path.join(OUT, 'dashboard-full.txt'), dashText);
  fs.writeFileSync(path.join(OUT, 'dashboard-full.html'), dashHtml);
  log('Dashboard text len=' + dashText.length);

  // Look for KPI labels/values
  const kpiEls = await page.locator('[class*=card i], [class*=Card i], section, [class*=kpi i]').evaluateAll(nodes =>
    nodes.map(n => ({
      cls: n.className?.toString().slice(0, 120),
      text: (n.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 180),
    }))
  ).catch(() => []);
  out.dashboardCardCandidates = kpiEls.filter(e => e.text.length > 3 && e.text.length < 180).slice(0, 40);

  // Probe common dashboard APIs
  try {
    const probes = await page.evaluate(async () => {
      const paths = ['/api/dashboard/kpi', '/api/dashboard/today', '/api/dashboard/overview',
                     '/api/dashboard/manager', '/api/dashboard', '/api/reports/revenue/overview',
                     '/api/reports/revenue/today', '/api/staff', '/api/members/count'];
      const out = [];
      for (const p of paths) {
        try {
          const r = await fetch(p, { credentials: 'include' });
          out.push({ path: p, status: r.status, body: (await r.text()).slice(0, 400) });
        } catch (e) {
          out.push({ path: p, error: e.message });
        }
      }
      return out;
    });
    out.apiProbes = probes;
  } catch (e) { out.apiProbesErr = e.message; }

  // STAFF — check manager tongtong visibility
  await page.goto(`${BASE}${LOCALE}/staff`, { waitUntil: 'networkidle', timeout: 20000 });
  await page.waitForTimeout(2500);
  const staffText = await page.locator('body').innerText();
  out.staffFullText = staffText;
  out.staffRows = await page.locator('table tbody tr').count();
  // Look for "显示全部" / "影子账号" filter
  const filters = await page.locator('button, label').allInnerTexts().catch(() => []);
  out.staffFilters = filters.filter(x => x.length < 30).slice(0, 30);
  // Try expanding filters
  try {
    const showAll = page.locator('button:has-text("显示全部"), label:has-text("显示全部")').first();
    if (await showAll.count() > 0) {
      await showAll.click({ timeout: 2000 });
      await page.waitForTimeout(1500);
      out.staffRowsAfterShowAll = await page.locator('table tbody tr').count();
      out.staffTextAfterShowAll = (await page.locator('body').innerText()).slice(0, 2000);
    }
  } catch (e) { out.staffShowAllErr = e.message; }

  // Try status=全部
  try {
    const statusSel = page.locator('select').first();
    if (await statusSel.count() > 0) {
      await statusSel.selectOption({ label: '全部' }).catch(() => statusSel.selectOption({ index: 0 }));
      await page.waitForTimeout(1500);
      out.staffRowsAfterStatusAll = await page.locator('table tbody tr').count();
    }
  } catch (e) { out.staffStatusErr = e.message; }
  await page.screenshot({ path: path.join(OUT, '10b-staff-after-filters.png'), fullPage: true });

  // REFUND dialog — open and capture
  await page.goto(`${BASE}${LOCALE}/bills`, { waitUntil: 'networkidle', timeout: 20000 });
  await page.waitForTimeout(2000);
  const firstBill = page.locator('table tbody tr').first();
  if (await firstBill.count() > 0) {
    await firstBill.click();
    await page.waitForTimeout(2500);
    out.billDetailUrl = page.url();
    const billText = await page.locator('body').innerText();
    out.billDetailExcerpt = billText.slice(0, 2000);
    // Try multiple refund button selectors
    const refundCandidates = await page.locator('button, a').evaluateAll(els =>
      els.filter(e => /退款|refund|退货/i.test(e.textContent || '')).map(e => ({
        tag: e.tagName, text: (e.textContent || '').trim().slice(0, 40), disabled: e.disabled,
      }))
    );
    out.refundCandidates = refundCandidates;

    // click first refund button
    const refundBtn = page.locator('button:has-text("退款"), button:has-text("Refund")').first();
    if (await refundBtn.count() > 0 && await refundBtn.isVisible()) {
      await refundBtn.click().catch(e => log('refund click err ' + e.message));
      await page.waitForTimeout(2000);
      await page.screenshot({ path: path.join(OUT, '05-refund-dialog.png'), fullPage: true });
      const dlg = page.locator('[role=dialog], dialog, .modal, [class*=Dialog i]').first();
      out.refundDialogText = (await dlg.innerText().catch(() => '')).slice(0, 2000);
      // Count form fields inside dialog
      out.refundSelects = await dlg.locator('select, [role=combobox]').count().catch(() => 0);
      out.refundInputs = await dlg.locator('input').count().catch(() => 0);
      out.refundTextareas = await dlg.locator('textarea').count().catch(() => 0);
      // Labels
      out.refundLabels = await dlg.locator('label').allInnerTexts().catch(() => []);
      // Close without submit
      await page.keyboard.press('Escape');
    } else {
      out.refundBtnAbsent = true;
    }
  }

  // MEMBERS detail page
  await page.goto(`${BASE}${LOCALE}/members`, { waitUntil: 'networkidle', timeout: 20000 });
  await page.waitForTimeout(2000);
  const firstRowLink = page.locator('table tbody tr a, table tbody tr').first();
  // try clicking operation button or row link
  const memberHref = await page.locator('table tbody tr a').first().getAttribute('href').catch(() => null);
  out.memberHref = memberHref;
  if (memberHref) {
    await page.goto(BASE + memberHref, { waitUntil: 'networkidle', timeout: 20000 });
    await page.waitForTimeout(2000);
    out.memberDetailUrl = page.url();
    out.memberDetailExcerpt = (await page.locator('body').innerText()).slice(0, 1500);
    await page.screenshot({ path: path.join(OUT, '03b-member-detail.png'), fullPage: true });
  }

  // Revenue report — compare to dashboard
  await page.goto(`${BASE}${LOCALE}/reports/revenue/overview`, { waitUntil: 'networkidle', timeout: 20000 });
  await page.waitForTimeout(2500);
  out.reportRevenueExcerpt = (await page.locator('body').innerText()).slice(0, 3000);

  // Revenue by-store — should be scoped
  try {
    await page.goto(`${BASE}${LOCALE}/reports/revenue/by-store`, { waitUntil: 'networkidle', timeout: 20000 });
    await page.waitForTimeout(2000);
    out.reportByStoreExcerpt = (await page.locator('body').innerText()).slice(0, 3000);
    await page.screenshot({ path: path.join(OUT, '09b-reports-by-store.png'), fullPage: true });
  } catch (e) { out.reportByStoreErr = e.message; }

  out.apiResponses = apiResponses.slice(-60);
  fs.writeFileSync(path.join(OUT, 'deep-findings.json'), JSON.stringify(out, null, 2));

  await browser.close();
}

main().catch(e => { log('err: ' + e.stack); process.exitCode = 1; });
