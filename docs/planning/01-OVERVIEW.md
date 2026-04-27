# Salon OS — 项目总览(OVERVIEW)

> 问"我们在造啥"看这里。问"谁做"看这里。问"什么时候完"看这里。
> 3 段以内说完。

## 做什么

替代中国茂日软件 Pro(mrrjvip)· 给 Joe Chow 的 SG 美业连锁自建 SaaS · **10 个 Pte Ltd 法人 · 11 家活店 · 35k 会员 · 5 年历史订单 558k 单**。

## 为什么做

- 中国 SaaS 不适配 SG · 无 GST · 无英文小票 · 微信支付用不上 · 短信 106 号段无法用 · 数据不在新加坡境内
- 原系统数据已脏(员工靠名字串,店关了不标,客户跨店看不清)· 改造成本 > 重写

## 技术栈(已锁)

- **Runtime**:Cloudflare Workers + Hono(TS)
- **DB**:Cloudflare D1(SQLite · 单库 `sg` · 20 表 · 表前缀分域 sys/org/emp/cst/prd/txn/fin)
- **Frontend**:Next.js 15 + Tailwind 4 + shadcn/ui + PWA + next-intl(zh-CN/en)
- **Storage**:KV × 2(tokens/cache) · R2 × 3(imports/docs/receipts)
- **Auth**:WebAuthn passkey + JWT(Phase 3 · 合同 C8)

## 团队分工

| 角色 | 做什么 |
|---|---|
| **Joe**(老板) | 业务决策 · 拍规则 · 17 店数据采集 · UAT 试用 · 接受 cutover |
| **Claude Opus(PM + 关键代码)** | 项目管理 · schema 设计 · 关键 business logic · agent 分发 + review |
| **Codex CLI(后端重活)** | 长任务 · C8 登录 · CF1 bulk load resume · 后端模块实现 |
| **Sonnet × 5(并行前端)** | C2-C6 每人一个模块 · 15-25 页各自拆 |
| **Sonnet × 1(i18n)** | C7 英文翻译 |

## 路线图(8-10 周 MVP)

| 周 | 阶段 | 交付 |
|---|---|---|
| W1(本周 ← 现在) | Phase 0 基建收尾 + Phase 1 web deploy | CF0/CF1/C9 完 · 前后端上线有壳 |
| W2-3 | Phase 2 设计师并行 · C2-C6 前端骨架 | 153 页可点击 · 对齐 mrrj 位置 |
| W2-3 | Phase 2.5 i18n · C7 英文 | locales/en.json 完整 |
| W3-5 | Phase 3 后端核心 · C8 登录 + 双签 + ledger + payroll 2026 | 所有 POS endpoint 活 |
| W5-6 | Phase 4 Integration · E2E + 对账 | Playwright + 冒烟 |
| W6-8 | Phase 5 UAT dual-run · 2-4 周 · 双系统并行 | daily bug fix |
| W8-10 | Phase 6 Cutover · 17 店同步切换 | mrrj 降级只读 · salon-os 上 |

## 规模 / 配额

- 预计日活:17 店 × 200 日均单 = 3,400 order writes/day · 远低于 D1 付费 5000 万/天
- 储存:5 年累积 ≈ 2-4 GB · 远低于 10 GB/DB 上限
- 读峰值:集团月报 + 日报 = ~10k reads/hour · 低于 2500 万/天
- 账单估:$5-20/月封顶(Workers Paid + CF Registrar 域名)

## 成功标准(Joe 签字条件)

1. UAT dual-run 两系统差异 < 1%(每日对账脚本证明)
2. Payroll 2026 算出的 CPF/FWL/底薪/佣金全部对得上 MOM/IRAS 标准
3. GST F5 导出通过 IRAS 接收
4. 17 店店长签字"比 mrrj 好用"
5. 1 周守望期无 P0

## 冷存(历史决定 · 不再翻)

- 用 D1 不用 Postgres
- 单库不分多库(跨库 JOIN/事务不支持)
- 买了 salonosg.com(CF Registrar)· 不用 3 级子域
- 11 实体映射已完成(详见 `docs/ENTITIES-STORES.md` 在 repo)
- Dan Hana beauty / Style beauty / callista studio beauty 都是同址美容子档
- Hougang 106 Style Fashion 已关店
- ms/ta 语言砍掉 · 只做 zh-CN + en
