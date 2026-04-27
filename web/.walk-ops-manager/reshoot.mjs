// Re-shoot dashboard with settled KPI values + reports/by-store + staff with skin switcher.
import { chromium } from '@playwright/test';
const OUT = '/tmp/salon-os-recon/ops-manager';
const BASE = 'https://salonosg.com';

async function main() {
  const b = await chromium.launch({ headless: true });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/zh-CN/login`, { waitUntil: 'networkidle' });
  await p.locator('input[type=text]').first().fill('jingli');
  await p.locator('input[type=password]').first().fill('8888');
  await p.locator('button[type=submit]').first().click();
  await p.waitForURL(/dashboard/);
  await p.waitForLoadState('networkidle');
  await p.waitForTimeout(5000); // let KPI settle
  await p.screenshot({ path: `${OUT}/01b-dashboard-settled.png`, fullPage: true });

  await p.goto(`${BASE}/zh-CN/reports/revenue/by-store`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(3500);
  await p.screenshot({ path: `${OUT}/09b-reports-by-store.png`, fullPage: true });

  await p.goto(`${BASE}/zh-CN/reports/staff/performance`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(3500);
  await p.screenshot({ path: `${OUT}/09c-reports-staff-performance.png`, fullPage: true });

  // Look for skin switcher dots at top right
  await p.goto(`${BASE}/zh-CN/dashboard`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(2000);
  const dots = await p.locator('header button').evaluateAll(btns => btns.map(b => ({
    text: (b.textContent || '').trim().slice(0, 20), aria: b.getAttribute('aria-label'), title: b.getAttribute('title'),
    class: b.className?.toString().slice(0, 60),
  })));
  console.log('header buttons:', JSON.stringify(dots, null, 2));

  // The 3 colored dots I saw in top-right area — try clicking them
  // Click second dot
  const skinDots = p.locator('header button[aria-label], header button[title]');
  const count = await skinDots.count();
  console.log('skin dot count', count);
  for (let i = 0; i < Math.min(count, 5); i++) {
    try {
      await skinDots.nth(i).click({ timeout: 2000 });
      await p.waitForTimeout(800);
      const htmlClass = await p.locator('html').getAttribute('class');
      const dataSkin = await p.locator('html').getAttribute('data-skin');
      console.log(`click dot ${i}: class=${htmlClass} skin=${dataSkin}`);
      await p.screenshot({ path: `${OUT}/12-skin-click${i}.png`, fullPage: true });
    } catch (e) { console.log('dot err', e.message); }
  }

  await b.close();
}
main().catch(e => { console.error(e); process.exitCode = 1; });
