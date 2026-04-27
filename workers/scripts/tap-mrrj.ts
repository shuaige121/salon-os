/**
 * Playwright-driven mrrjvip API tap.
 *
 * 1. 启动真 Chromium 带 UI（你能看到）
 * 2. 你在弹窗里登录 mrrjvip (30 秒)
 * 3. 登录后脚本自动点多个菜单触发业务 XHR
 * 4. 捕获所有 /storeApp/* 的请求+响应 → /tmp/mrrj-api-capture.json
 * 5. 顺便导出 cookies → /tmp/mrrj-cookies.json
 *
 * run: npx tsx scripts/tap-mrrj.ts
 */

import { chromium, type Request, type Response } from "playwright";
import { writeFileSync } from "node:fs";

interface Capture {
  ts: number;
  phase: "request" | "response";
  url: string;
  method?: string;
  status?: number;
  headers: Record<string, string>;
  body?: string | null;
}

const captures: Capture[] = [];
const apiHosts = /(mrrjvip\.com|proenterprise|promembermarket)/i;

async function main() {
  console.log("═══ launching Chromium (headful) ═══");
  const browser = await chromium.launch({
    headless: false,
    args: [
      "--disable-blink-features=AutomationControlled",
    ],
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
  });
  const page = await context.newPage();

  const dumpFile = "/tmp/mrrj-api-capture.json";
  function incrementalDump() {
    try {
      writeFileSync(dumpFile, JSON.stringify(captures, null, 2));
    } catch {}
  }

  page.on("request", (req: Request) => {
    if (!apiHosts.test(req.url())) return;
    captures.push({
      ts: Date.now(),
      phase: "request",
      url: req.url(),
      method: req.method(),
      headers: req.headers(),
      body: req.postData() ?? null,
    });
    incrementalDump(); // 每条都落盘,不怕中断丢
  });

  page.on("response", async (res: Response) => {
    const url = res.url();
    if (!apiHosts.test(url)) return;
    if (!/storeApp|api|login|member|order|store|employee|home|oem/.test(url)) return;
    try {
      const body = await res.text();
      captures.push({
        ts: Date.now(),
        phase: "response",
        url,
        status: res.status(),
        headers: res.headers(),
        body: body.slice(0, 10_000),
      });
      incrementalDump();
    } catch {}
  });

  console.log("═══ opening https://www.mrrjvip.com/login ═══");
  await page.goto("https://www.mrrjvip.com/login", { waitUntil: "domcontentloaded" });

  // 页面叠一个大红 banner 让用户一眼看到
  await page.evaluate(() => {
    document.title = "🔴 LOGIN HERE · " + document.title;
    const b = document.createElement("div");
    b.innerText = "⬇️ 在此窗口登录 mrrjvip (这是 Claude 开的自动化窗口, 跟你原 Chrome 是分开的)";
    b.style.cssText =
      "position:fixed;top:0;left:0;right:0;background:#C46954;color:white;padding:14px;z-index:999999;font-size:18px;text-align:center;font-family:system-ui,sans-serif;box-shadow:0 4px 12px rgba(0,0,0,.25);";
    document.body.prepend(b);
  }).catch(() => {});

  // 全屏置顶让用户注意到
  await page.bringToFront();

  console.log();
  console.log("╔═══════════════════════════════════════════════════════════╗");
  console.log("║                                                           ║");
  console.log("║   ⚠️  新弹出的 Chromium 跟你原 Chrome 不共享 session      ║");
  console.log("║   ⚠️  要在新窗口里输手机号 + 密码登录                      ║");
  console.log("║   窗口标题前缀 '🔴 LOGIN HERE' + 顶部红 banner             ║");
  console.log("║                                                           ║");
  console.log("║   登录成功进入 /admin/ 后, 自动抓 6 菜单 API              ║");
  console.log("║   最长等 15 分钟                                           ║");
  console.log("║                                                           ║");
  console.log("╚═══════════════════════════════════════════════════════════╝");
  console.log();

  // 登录成功判定: 离开 /login 页就算 (真实茂日会跳 /home)
  const deadline = Date.now() + 15 * 60_000;
  while (Date.now() < deadline) {
    try {
      await page.waitForURL(
        (url) => {
          const s = url.toString();
          return !s.includes("/login") && s.startsWith("https://www.mrrjvip.com/");
        },
        { timeout: 5000 },
      );
      break;
    } catch {
      const cur = page.url();
      const elapsed = Math.round((15 * 60_000 - (deadline - Date.now())) / 1000);
      process.stdout.write(`  [wait ${elapsed}s] current: ${cur.slice(0, 100)}\n`);
    }
  }

  if (Date.now() >= deadline) {
    console.error("等登录超时 15 分钟. 浏览器保持打开 60 秒供你自己操作");
    await page.waitForTimeout(60_000);
    await browser.close();
    process.exit(2);
  }

  console.log("═══ 登录成功 · SPA 加载中 ═══");
  await page.waitForTimeout(3000);

  const beforeCount = captures.length;
  console.log(`  已捕获 ${beforeCount} 条 (登录 + 首屏)`);

  // 再次 overlay banner 提示用户: 请自己点菜单
  await page.evaluate(() => {
    const old = document.querySelectorAll("div[data-tap-banner]");
    old.forEach((n) => n.remove());
    const b = document.createElement("div");
    b.setAttribute("data-tap-banner", "1");
    b.innerText = "✅ 已进 admin · 请手动点 [会员 / 订单 / 员工 / 库存 / 报表] 各一次 · 给我 3 分钟抓 API";
    b.style.cssText =
      "position:fixed;top:0;left:0;right:0;background:#4a8;color:white;padding:14px;z-index:999999;font-size:16px;text-align:center;font-family:system-ui,sans-serif;box-shadow:0 4px 12px rgba(0,0,0,.25);";
    document.body.prepend(b);
  }).catch(() => {});

  console.log();
  console.log("╔═══════════════════════════════════════════════════════════╗");
  console.log("║  ✅ 已进 admin                                             ║");
  console.log("║                                                           ║");
  console.log("║  请在浏览器里【手动】点几个菜单:                            ║");
  console.log("║    会员 · 员工 · 单据 · 库存 · 报表 · 方案                 ║");
  console.log("║  每点一个等 3 秒 API 加载                                  ║");
  console.log("║                                                           ║");
  console.log("║  3 分钟后脚本自动结束                                      ║");
  console.log("╚═══════════════════════════════════════════════════════════╝");
  console.log();

  // 3 min 被动监听 + 状态输出
  const monitorEnd = Date.now() + 3 * 60_000;
  let lastCount = captures.length;
  while (Date.now() < monitorEnd) {
    await page.waitForTimeout(10_000);
    const newCount = captures.length;
    const storeAppCount = captures.filter((c) =>
      c.phase === "request" && c.url.includes("/storeApp/"),
    ).length;
    console.log(
      `  [${Math.round((Date.now() - (monitorEnd - 3 * 60_000)) / 1000)}s] ` +
      `total=${newCount} (+${newCount - lastCount})  /storeApp/=${storeAppCount}`,
    );
    lastCount = newCount;
  }

  const cookies = await context.cookies();
  writeFileSync("/tmp/mrrj-cookies.json", JSON.stringify(cookies, null, 2));
  writeFileSync(
    "/tmp/mrrj-api-capture.json",
    JSON.stringify(captures, null, 2),
  );

  console.log();
  console.log(`═══ captured ${captures.length} network events ═══`);
  console.log("saved:");
  console.log("  /tmp/mrrj-cookies.json");
  console.log("  /tmp/mrrj-api-capture.json");
  console.log();
  console.log("请求 host 分布:");
  const hosts: Record<string, number> = {};
  for (const c of captures) {
    try {
      const h = new URL(c.url).host;
      hosts[h] = (hosts[h] ?? 0) + 1;
    } catch {}
  }
  for (const [h, n] of Object.entries(hosts).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${n.toString().padStart(4)}  ${h}`);
  }

  console.log("\n浏览器保持打开 10 秒 · 可继续操作 · 之后关闭");
  await page.waitForTimeout(10_000);
  await browser.close();
  console.log("done");
}

main().catch((err) => {
  console.error("fatal:", err);
  process.exit(1);
});
