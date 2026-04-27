import { chromium } from '@playwright/test';
async function main() {
  const b = await chromium.launch({ headless: true });
  const ctx = await b.newContext({ locale: 'zh-CN', viewport: { width: 1200, height: 800 } });
  const p = await ctx.newPage();
  await p.goto('https://salonosg.com/zh-CN/login');
  await p.locator('input[type=text]').first().fill('jingli');
  await p.locator('input[type=password]').first().fill('8888');
  await p.locator('button[type=submit]').first().click();
  await p.waitForURL(/dashboard/);
  // Try 3 different IDs
  const ids = ['1905159299648180224', '9999999999999999999', '1794651075302866946'];
  for (const id of ids) {
    await p.goto(`https://salonosg.com/zh-CN/members/${id}`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1500);
    const t = await p.locator('body').innerText();
    console.log(`ID ${id}: store=${(t.match(/归属店\s*\n\s*([^\n]+)/) || [])[1] || 'N/A'} name=${(t.match(/返回会员列表\s*\n\s*([^\n]+)/) || [])[1] || 'N/A'}`);
  }
  await b.close();
}
main().catch(e => console.error(e));
