# TODO — Salon OS

> 活 todo 列表。完成就勾掉 ☑ + 日期。session 切换必读。
> 更大阶段规划看 `docs/PROGRESS.md` · 不重复。

## 🔥 正在做

- [ ] **灌 537k orders 到 sg D1**(2026-04-23 启动)
  - 串行 wrangler · 108 chunks × 5000 rows
  - 后台 bash + Monitor 跟踪事件
  - 完成后跑 `migration/transform/verify.py` 核对

## 下一步(灌完就做)

- [ ] 跑 `verify.py` 输出 row counts + FK integrity + 按年/店/类型切片
- [ ] 填 `migration/MIGRATION-REPORT.md` 实际数字
- [ ] 更新 `docs/PROGRESS.md` + `docs/MASTER-PLAN.md §14`
- [ ] commit + push

## Phase 0 → 1 过渡

- [ ] ~~CF D1 + 域名 + api deploy~~ ✅ 2026-04-23
- [ ] ~~Schema 20 表~~ ✅ 2026-04-23
- [ ] ~~org_entities + org_stores + payment_methods 种子~~ ✅ 2026-04-23
- [ ] ~~emp_employees(317) + cst_customers(35k)~~ ✅ 2026-04-23
- [ ] txn_orders(537k)← **当前**
- [ ] txn_order_items(从 paymentItem 展开,537k+ 行)
- [ ] cst_card_types + cst_cards(从 open_card.jsonl 提取)
- [ ] prd_products + prd_categories(从 inventory_categories.jsonl + orders.extension.items)

## Phase 1 · web 真实 deploy

- [ ] `pnpm -C web deploy` · 验 `salonosg.com/`(目前 CF Registrar 买完就没配过根路径)
- [ ] 链接 api.salonosg.com 的 fetch(CORS + env var)

## Phase 2 · 5 个设计师合同并行(用 Sonnet agents)

- [ ] C2 POS `/cashier` 15 页
- [ ] C3 会员 + WhatsApp + 投诉 12 页
- [ ] C4 员工 + 打卡 + HR 18 页
- [ ] C5 报表 25 页
- [ ] C6 设置 + 合规 20 页

## Phase 2.5 · i18n(Sonnet 并行)

- [ ] `locales/en.json`
- [ ] ~~locales/ms.json + ta.json~~ 砍掉(C1 时决定)

## Phase 3 · Backend 核心(串行 · 建议 Codex)

- [ ] C8 登录:WebAuthn + JWT HS256 + Argon2id + `/auth/login` `/auth/me` `/auth/register`
  - Joe 2026-04-23 问过 "账密可以上线了吗":**目前不能,用 mock**
  - 下次启动时问 Joe:走 A(Claude 做)/ B(Codex 做)/ C(再拖)
- [ ] 双签交易服务
- [ ] Ledger posting(journal_entries · chart_of_accounts)
- [ ] Payroll 2026 CPF/SDL/FWL
- [ ] WhatsApp Business Cloud API + 客户号代理
- [ ] 投诉自动 routing + SLA

## 长尾 · Joe 待拍(不紧急)

看 `docs/MASTER-PLAN.md §13`。当前还 10 条待决(14 原项 → 已吸收 4 条从 BUSINESS-RULES)。

## Blockers 必须记

- [ ] 2 家更早关店(Callista@Spa 2024 / callistabeauty 2023)原法人未知 → 订单暂不迁 · `needs_review=1`
- [ ] 10 Pte Ltd 的 GST 注册状态待 Joe 补(IRAS 查) → 默认都 `gst_registered=0`
- [ ] Meta Business Suite 注册 → Joe
- [ ] 业务决策 10 项(MASTER-PLAN §13 剩余)→ Joe
- [ ] 数据采集 17 店全量(已拿 03-data 是 Joe 本机一次性导出,未来靠 scraper/UI export)

## 下次 session 你要做的(默认)

1. 先读这份 TODO.md + CLAUDE.md
2. 检查 git log --oneline -10 + apply.log 末尾 看后台 loader 是否已完成
3. 如果 loader 完了 · 跑 verify.py + 填报告 + commit
4. 如果没完 · 等或重启
5. 然后问 Joe 下一步推哪个
