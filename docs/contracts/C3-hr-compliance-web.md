# 合同 C3 · HR 薪酬合规 web 页(数据门禁 + 缴纳摘要)

## 必读环境(fresh agent 先照这做)
- 仓库(canonical):`/mnt/d/claude-code-cli/wsl/projects/salon-os`,前端在 `web/`(Next.js 15 App Router)。先读 `docs/HANDOFF.md`。
- **运行版 web 在 leonardpc** `~/salon-run/web`(canonical 的 web 是 demo 混淆态,以 leonardpc 为准并双写)。改 web 后:推送改的文件 → `ssh leopc 'cd ~/salon-run/web && rm -rf .next && npx next build'` → `ssh leopc 'systemctl --user restart salon-web'`(端口 3100)。**必 `rm -rf .next` 否则 chunk 404**。
- 后端 API 端口 8787;web 经 Next rewrite 同源 `/api/*` 代理。测试账号 `owner` / `Salonosg-2026`。
- 验证:`cd web && npx tsc --noEmit` 干净 + 真实 Chrome 点测。

## 目标
给 HR 一个**可点的合规页**,消费两个已建端点,让“跑薪前查数据 + 缴款拿数字”不用 curl。

## 现状(端点已就绪,只缺 UI)
- `GET /api/payroll/readiness?entity_id=&period_start=&period_end=` → `{ready, total_active, issue_count, issues:[{staff_id,name,residency,missing:[...]}]}`。
- `GET /api/payroll/runs/:id/statutory` → `{cpf:{employees,total_*,deadline,channel}, levy:{workers,total,deadline}, sdl, ir8a}`。
- 实体列表可从 `GET /api/settings/stores`(返 entities/stores;owner 全量)取。run 列表 `GET /api/payroll/runs`。
- **模板**:`web/src/app/[locale]/(web)/reports/compliance/cpf/cpf-client.tsx`(我刚修过,标准“调真 API + 错误/空态 + 用 `apiFetch`”写法,含 `const all = (rows ?? []) as typeof FIXTURE` 这种避免 implicit-any 的 cast)。导航在 `reports-submenu.tsx` / `settings-submenu.tsx`。i18n 在 `web/messages/{zh-CN,en}.json`。

## 步骤
1. 新页 `web/src/app/[locale]/(web)/reports/payroll-compliance/`(或归到 settings):
   - **A 区 数据门禁**:entity 下拉 + period → 调 readiness → 红/绿汇总 + 每个有问题员工列“缺什么”(红牌)。ready 时绿条放行。
   - **B 区 缴纳摘要**:选一个 payroll run → 调 statutory → 卡片展示 CPF(总额+截止+每员工 OW/AW/雇员雇主额)、levy(每外劳 tier+月费+截止)、SDL、IR8A 截止;突出**截止日**。
2. 加导航项(`posDevices` 那样:submenu 加 item + lucide 图标 + i18n `payrollCompliance` 中英键)。
3. 严格 TS、空数据兜底(参考 cpf-client 的 cast 写法)。`rm -rf .next` 重建。

## 文件
- 新建 `payroll-compliance/page.tsx` + `*-client.tsx`。
- `web/src/app/[locale]/(web)/reports/reports-submenu.tsx`(加导航)。
- `web/messages/{zh-CN,en}.json`(加 i18n 键)。
- `web/next.config.ts` 的 CSP 已含 `127.0.0.1:*`(POS 用),本合同**不需**改 CSP。

## 验证(真实 Chrome,别只 typecheck)
- Playwright + 系统 Chrome(`/usr/bin/google-chrome` headless,见 `~/salon-run/web/_*.mjs` 历史脚本):owner 登录 → 打开新页 → readiness 显示红牌(live 29 人全 foreigner 缺 pass)→ 选 run → statutory 显示 CPF/levy/SDL 数字 + 截止日。截图 + 零 console error。
- 注意:statutory 需要一个**已算过的 payroll run**;先跑一个(参考 HANDOFF §6)或在页里引导先建 run。

## 禁区
- 不改后端端点逻辑(只消费)。不改 CPF/levy 计算。不 revert 别人 web 改动;canonical web 是 demo 态,**以 leonardpc 运行版为准并双写**。

## 完成标志
页面真机可用 + 截图 + 零 console error;canonical 与 leonardpc 都落;`SYSTEM-FUNCTIONALITY.md` 附录 B 标注该 UI 已建。
