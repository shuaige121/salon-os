// Verify scope of members list, bills count, reports via direct API probing.
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const OUT = '/tmp/salon-os-recon/ops-manager';
const BASE = 'https://salonosg.com';

const out = {};

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' });
  const page = await ctx.newPage();

  const responses = [];
  page.on('response', async r => {
    const u = r.url();
    if (u.includes('api.salonosg.com') && !/static|\.js|\.css|\.svg|\.png/.test(u)) {
      let body = '';
      try { body = (await r.text()).slice(0, 2000); } catch {}
      responses.push({ url: u, status: r.status(), body });
    }
  });

  await page.goto(`${BASE}/zh-CN/login`, { waitUntil: 'networkidle' });
  await page.locator('input[name=username], input[type=text]').first().fill('jingli');
  await page.locator('input[type=password]').first().fill('8888');
  await page.locator('button[type=submit]').first().click();
  await page.waitForURL(/dashboard/);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(2000);

  // Dashboard already triggered /api/stats — captured above
  // Now trigger members list
  await page.goto(`${BASE}/zh-CN/members`, { waitUntil: 'networkidle', timeout: 20000 });
  await page.waitForTimeout(2500);

  // Trigger bills list
  await page.goto(`${BASE}/zh-CN/bills`, { waitUntil: 'networkidle', timeout: 20000 });
  await page.waitForTimeout(2500);

  // Staff
  await page.goto(`${BASE}/zh-CN/staff`, { waitUntil: 'networkidle', timeout: 20000 });
  await page.waitForTimeout(2500);

  // Revenue overview
  await page.goto(`${BASE}/zh-CN/reports/revenue/overview`, { waitUntil: 'networkidle', timeout: 20000 });
  await page.waitForTimeout(2500);

  // Revenue by-store
  await page.goto(`${BASE}/zh-CN/reports/revenue/by-store`, { waitUntil: 'networkidle', timeout: 20000 });
  await page.waitForTimeout(2500);

  out.apiCalls = responses;

  // Also directly probe each API via devtools fetch
  const probeResults = await page.evaluate(async () => {
    const paths = [
      'https://api.salonosg.com/api/members/list?page=1&limit=5',
      'https://api.salonosg.com/api/members?page=1&limit=5',
      'https://api.salonosg.com/api/bills?page=1&limit=5',
      'https://api.salonosg.com/api/orders?page=1&limit=5',
      'https://api.salonosg.com/api/staff/list',
      'https://api.salonosg.com/api/staff',
      'https://api.salonosg.com/api/reports/revenue/overview',
      'https://api.salonosg.com/api/reports/revenue/by-store',
      'https://api.salonosg.com/api/stats',
    ];
    const out = [];
    for (const p of paths) {
      try {
        const r = await fetch(p, { credentials: 'include' });
        out.push({ path: p, status: r.status, body: (await r.text()).slice(0, 2500) });
      } catch (e) {
        out.push({ path: p, error: e.message });
      }
    }
    return out;
  });
  out.directProbes = probeResults;

  // Check refund dialog opening — different selector
  await page.goto(`${BASE}/zh-CN/bills`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  const firstRow = page.locator('table tbody tr').first();
  await firstRow.click();
  await page.waitForTimeout(2500);
  const afterClickUrl = page.url();
  out.afterRowClickUrl = afterClickUrl;
  // Try navigating directly to an order detail we saw
  await page.goto(`${BASE}/zh-CN/bills/C202604210002`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);
  out.billDetailPage = {
    url: page.url(),
    bodyExcerpt: (await page.locator('body').innerText()).slice(0, 3000),
  };
  await page.screenshot({ path: `${OUT}/04b-bill-detail-direct.png`, fullPage: true });

  // Find refund button on detail page
  const refundCandidates = await page.locator('button').evaluateAll(btns =>
    btns.filter(b => /退款|refund/i.test(b.textContent || '')).map(b => ({
      text: (b.textContent || '').trim(), visible: b.offsetParent !== null, disabled: b.disabled,
    }))
  );
  out.refundCandidatesOnDetail = refundCandidates;
  if (refundCandidates.length > 0) {
    const rb = page.locator('button:has-text("退款"), button:has-text("Refund")').first();
    if (await rb.count() > 0 && await rb.isEnabled()) {
      await rb.click();
      await page.waitForTimeout(2000);
      await page.screenshot({ path: `${OUT}/05b-refund-dialog-v2.png`, fullPage: true });
      // Collect all form elements in modal
      const dlgAny = page.locator('[role=dialog], .fixed, [class*=Dialog i], [class*=Modal i], [data-state=open]').first();
      out.refundDialogV2 = {
        text: (await dlgAny.innerText().catch(() => '')).slice(0, 3000),
        inputs: await dlgAny.locator('input').count().catch(() => 0),
        selects: await dlgAny.locator('select, [role=combobox]').count().catch(() => 0),
        textareas: await dlgAny.locator('textarea').count().catch(() => 0),
        labels: await dlgAny.locator('label').allInnerTexts().catch(() => []),
      };
      // Try global (page-level) form elements too
      out.pageInputsAfterRefund = await page.locator('input').count();
      out.pageTextareas = await page.locator('textarea').count();
      out.pageSelects = await page.locator('select, [role=combobox]').count();
      // Grab full page HTML slice after clicking
      const afterHtml = await page.content();
      fs.writeFileSync(`${OUT}/refund-after-click.html`, afterHtml);
    }
  }

  fs.writeFileSync(`${OUT}/scope-findings.json`, JSON.stringify(out, null, 2));

  await browser.close();
}

main().catch(e => { console.error(e); process.exitCode = 1; });
