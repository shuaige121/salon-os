# Salon OS · Sales Strategy

> Author: Joe Chow · Last updated: 2026-04-28
> 受众：Joe + 销售协作者。一切对外文案、定价、Pitch 都从这里出。
> 真相源：本文 + `docs/PROGRESS.md`（什么功能已上线 / 还 ⏸）。
> 联系：WhatsApp **+65 9296 2667** · https://wa.me/6592962667

---

## §1 ICP 画像（Ideal Customer Profile）

新加坡本地美业 SME。**不打全球大连锁**（不烧钱抢 Mindbody 客户），打"用 Excel + 谷歌表 + 大众微信群"和"被中国软件卡脖子"的中型独立店。

### 优先级 P1 · **多店独立连锁（3-15 店）** ← 主攻

- 痛：Excel 对账崩溃、店长各做各的、合同卡负债算不清、CPF / GST / IR8A 季度焦虑
- 规模：年流水 SGD 800k–6M、员工 8–60 人、卡金负债 SGD 100k–2M
- 行业：连锁美发 / 美甲 / 美容 / 美睫 / Spa / Brow Bar
- 心理：怕被 Vagaro / Boulevard 美式订阅模板锁死，看重"我老板亲自踩过坑"
- 触达：Joe 个人在 SG 美业老板圈的口碑 + WhatsApp 私聊 + 行业茶话会
- LTV：高 · 一签 24 个月起 · 转化后基本不流失（数据迁移成本反向锁定我们）

### 优先级 P2 · **中国软件不爽的存量用户**（mrrjvip / 美客 / 博卡 SG 用户）

- 痛：UI 老旧（2015 风）、繁体/英文支持烂、客服在中国深夜不响应、不合规 SG GST F5、不出 IR8A AIS 直传
- 规模：1-10 店、现已用 mrrj 类似产品 2-5 年
- 抢点：**1:1 复刻他们用的开单/卡金/提成规则**（学习曲线为 0）+ 帮迁数据
- 触达：mrrj 微信群挖人（Joe 自己就在群里）+ 老板互相介绍
- 折扣抓手：**前 3 个月 50% off** + 免费数据迁移
- 风险：客户惯性大 · 需要"Joe 老板亲签"信任背书

### 优先级 P3 · **新开 1-2 店的独立 boss**

- 痛：开业三月就发现 Square / 谷歌表玩不转 SG 美业（卡金、提成、CPF）
- 规模：1-2 店、员工 3-10 人、流水 SGD 30k-200k/月
- 抢点：Lite 档便宜、当晚就能跑、SGT 时区 + GST 9% 默认配好
- 触达：HairCuttery / Reddit r/singapore / 美业 Telegram 群、Google "salon POS Singapore"
- LTV：中 · 但量大、做漏斗最上端
- 风险：价格敏感 · 流失率高 · 首年留存目标 70%

---

## §2 定价策略（SGD · GST 另计）

### 三档定价

| 档位 | 月费（年付） | 月付价 | 门店上限 | 员工 | 主打 ICP |
|---|---|---|---|---|---|
| **Lite** | **S$ 88/月** | S$ 108/月 | 1 店 | ≤ 8 人 | P3 新独立店 |
| **Pro** | **S$ 248/月** | S$ 298/月 | 3 店 | ≤ 25 人 | P1 / P2 中型 |
| **Chain** | **S$ 588/月** 起 | quote | 4 店起 · 无上限 | 无上限 | P1 多店连锁 |

> 启动期（前 50 个客户）所有档 **首 3 个月 50% off** + 免费数据迁移（mrrj / 美客 / Excel）。

### 各档功能对照（仅列已落地或本季内确定上线的功能）

| 模块 | Lite | Pro | Chain |
|---|---|---|---|
| POS 收银（开单 · 卡金核销 · 多支付方式） | ✅ | ✅ | ✅ |
| 会员 + 卡金 / 次卡 / 储值（合同负债清账） | ✅ | ✅ | ✅ |
| 员工排班 + 打卡（QR + GPS） | ✅ | ✅ | ✅ |
| 提成 / Commission 结算 | 基础 | ✅ 自定义规则 | ✅ + 跨店分润 |
| 报表（日结 · 月结 · 现金流 · 负债表） | 基础 5 张 | 全套 25 张 | + 自定义看板 |
| GST F5 导出（IRAS） | ✅ | ✅ | ✅ |
| IR8A / CPF / SDL 月报 | — | ✅ | ✅ |
| WhatsApp 通知（自动收据 / 预约提醒） | 100 条/月 | 1000 条/月 | 不限 |
| 投诉公开表单 + 自动分派 | — | ✅ | ✅ |
| 多店切换 / 跨店调拨 / 中央仓库存 | — | ✅ 3 店 | ✅ 无上限 |
| 双签 / 风控（≥ S$1000 大单 bank slip） | — | ✅ | ✅ |
| Onboarding 培训（远程） | 自助 | 2 小时 | 半天上门 |
| 客服 SLA | 邮件 48h | WhatsApp 12h | WhatsApp 4h + 专属 |
| 数据导出（CSV / SQL dump） | ✅ | ✅ | ✅ + API |

> 注：WebAuthn 生物识别登录、Payroll 引擎全自动 IR8A AIS 直传仍在 ⏸（见 `docs/PROGRESS.md`）。**销售口径**：「2026 Q3 上线」，不写"现已上线"。

### 定价心理学解读

- **S$ 88 锚点**：低于 Vagaro Standard（约 USD 24 ≈ SGD 32 但只算 1 staff，加 2-5 staff 就到 USD 50 ≈ SGD 67，再加 SMS / Forms / Marketing 模块到 USD 100+ ≈ SGD 135+）。我们 S$ 88 不再加 add-on，**总持有成本反而便宜**
- **S$ 248 主推**：略低于 Boulevard Essentials（USD 158-176/月 ≈ SGD 213-237），但包含 SG 合规（GST / IR8A / CPF），Boulevard 不出 SG 报表
- **S$ 588 锚高**：让 Pro 显得便宜 · Chain 客户实际成交价 quote 在 S$ 600-1500/月（按门店数 + 员工数 + 卡金负债规模）

### 竞品对比表（SGD 估算，按官网公开价 + USD 1.35 汇率）

| 厂商 | 起步价 | 中档 | 高档 | SG 合规 | 中文 | SG 客服 | 多店 |
|---|---|---|---|---|---|---|---|
| **Salon OS** | S$ 88 | **S$ 248** | S$ 588+ | ✅ 原生 | ✅ 简体/英 | ✅ Joe 本人 | ✅ |
| Vagaro | ~S$ 40（1 人） | ~S$ 95 + add-ons | ~S$ 200+ | ❌ | ❌ | 美东时区 | 加价 |
| Boulevard | S$ 213+ | — | quote | ❌ | ❌ | 美时区 | ✅ |
| Booksy | ~S$ 40 | ~S$ 105 | quote | ❌ | ❌ | 欧/美 | 限 |
| Phorest | S$ 130+ quote | quote | quote | ❌ | ❌ | 欧 | ✅ |
| Mindbody | ~S$ 175+ | quote | quote | ❌ | ❌ | 美 | ✅ |
| Treatwell | 流量分成 | — | — | 部分 | ❌ | 欧 | 限 |
| **mrrj 茂日** | RMB 报价 ≈ S$ 60 | ≈ S$ 150 | ≈ S$ 400 | ❌ | ✅ | 中国深圳 | ✅ |

> 数据来源：各厂 2026 公开价（StackScored / Capterra / Glossystack / Phorest 官网），按 USD 1 = SGD 1.35 折算 · mrrj 价为 Joe 实际谈判记录。

### 折扣权限矩阵

| 谁 | 可放折扣 | 触发条件 |
|---|---|---|
| 销售 / SDR | 0%（按表报） | 默认 |
| 销售 / SDR | 首 3 月 50% | 启动期 50 客户内 · 自动 |
| 销售 / SDR | 年付额外 9% off | 客户主动问 |
| Joe | 全档自由 | 关键客户 / 多店签长约 / 标杆案例换免费 12 月 |

---

## §3 对比 mrrjvip 的 6 个优势

1. **SG 合规原生**——GST F5 一键导 IRAS、IR8A 直传 AIS、CPF 2026 新 rate / SDL 0.25% / FWL 自动分级；mrrj 出来的报表手工拆 GST、年底 IR8A 全员手敲
2. **新加坡时区 + 多语言**——SGT 时区、PH 节日、SGD 货币、简体 + 英文（未来 ms / ta），mrrj 永远 GMT+8 但是中国节假日、繁简混乱
3. **现代 UI / iPhone 原生体验**——Tailwind 4 + iOS PWA、iPhone SE 起跑流畅；mrrj 还是 2015 微信小程序 + Bootstrap
4. **本地服务 + 老板亲自下场**——Joe Chow 在 SG 17 店踩过所有坑、WhatsApp 当面解释；mrrj 客服在深圳、繁中文档机翻、半夜不响应
5. **数据完全在 SG 边缘节点（CF）**——Cloudflare SG POP 零延迟、数据不出境（PDPA 友好）；mrrj 全在中国阿里云，PDPA 灰色
6. **MIT-style 数据自由**——CSV / SQL dump 随时导、未来开 API；mrrj 数据导出要找客服收钱、字段加密锁死

---

## §4 5 大卖点 Hook（一句话）

1. **「老板亲自下海建的、专给 SG 美业用的 SaaS」**——同行说话，不是码农说话
2. **「按 IRAS 报表、按 CPF 出粮——做账时间从 3 天降到 30 分钟」**——直接打财务痛点
3. **「30 秒开单、卡金不漏算、提成员工自己看」**——员工 + 老板都受益
4. **「告别中国软件 502 半夜白屏，新加坡边缘 200ms 响应」**——技术差异感性化
5. **「迁移免费、首 3 月半价、不爽 30 天全退」**——降决策门槛

---

## §5 异议处理（10 条）

| # | 客户疑虑 | 回应 |
|---|---|---|
| 1 | 「我现在 mrrj 用得好好的，为什么换？」 | 不是用得好不好，是您算 IR8A、出 GST F5 还在手工拆吧？我帮您算笔账：3 个店 × 8 小时手工 / 月 × 12 月 × 时薪 = S$ X，我们一年帮您省的工时就够付订阅 |
| 2 | 「太贵了 S$ 248」 | Pro 档 S$ 248 = 您一个 stylist 一天的提成。这一年帮您追回的卡金对账、漏报 GST 一次罚款的钱，远不止 S$ 3000 |
| 3 | 「数据迁移会丢吗？」 | 我们做 dual-run（新旧并行 2-4 周）、每天对账 script、不一致老板拍板 · 17 店连锁我们自己 cutover 过、零数据丢失 |
| 4 | 「员工不会用怎么办」 | UI 1:1 复刻 mrrj 关键流程（开单 / 卡金）、按钮位置都没变 · 配 2 小时远程培训 + 3 个员工常见问题视频 |
| 5 | 「老板我懂技术 · CF Workers 万一倒了？」 | Cloudflare 99.99% SLA · 比国内云高一个量级 · 数据每日导出 R2、您随时可以拿走 SQL dump |
| 6 | 「合同要不要锁我 24 个月？」 | 不锁。月付随时停 · 年付才 9% 折扣换承诺 · 30 天无理由全退 |
| 7 | 「我连锁 8 店、你做得动？」 | 我自己 17 店刚 cutover 完，**我就是 Customer 0** · Chain 档专门为多店设计 |
| 8 | 「WhatsApp 接 Meta 麻烦不？」 | 我们帮您注册 Business Suite、发模板、Meta 审核都我们盯，您只签授权 |
| 9 | 「Vagaro / Boulevard 国际大牌不是更稳？」 | 国际牌不出 IR8A AIS、不算 CPF、不识 SG 节假日。您每月还得请会计单算一遍——您算下省的钱 vs 多付的会计费 |
| 10 | 「我看您还在 MVP 阶段、不稳定」 | 17 店真实数据每天跑、Joe 自己作老板用、您可以来店里看实机 · 不行月付 S$ 88 试一个月，不爽就走 |

---

## §6 Cold Outreach 模板

### WhatsApp · 中文版（首次接触）

```
Boss [姓]，您好，我是 Joe Chow，做美业连锁的（17 店、5 个品牌）。

我自己用 mrrj 用了 5 年实在受不了——GST F5 手工拆、IR8A 年底全员手敲、客服在深圳半夜不响应。

所以今年自己做了一套——Salon OS · 专门针对 SG 美业 · 已经替换我自己 17 店在跑。

想问下您家店现在做账时间长吗？我可以发个 5 分钟视频您看看，或者我直接来您店里 demo。

不卖货，先认识。
— Joe · WhatsApp 这个号
```

### WhatsApp · English

```
Hi Boss [name], this is Joe Chow — I run 17 salons across 5 brands in SG.

I used mrrj for 5 years and got tired of: manual GST F5 split, IR8A typed by hand,
support team in Shenzhen who never replies after 6pm.

So I built Salon OS — a SaaS made for SG salons by an SG salon owner. Already running
my own 17 shops live.

Quick Q: how many hours/month does your bookkeeper spend on GST + payroll?
Happy to send a 5-min walkthrough video, or drop by your shop for a live demo.

Not selling — just connecting first.
— Joe · this WhatsApp
```

### EDM · 中文（cold list · mrrj / 美客存量）

```
主题：Boss [姓]，做账时间能从 3 天压到 30 分钟吗？

[正文]
我是 Joe Chow，SG 美业连锁 17 店老板。

去年我们花了整整 6 个月 cutover 中国软件 → 自建 SaaS · 上线后：
  · 月度做账时间：3 天 → 30 分钟
  · IR8A 年底地狱：2 周 → 1 键导出
  · 卡金对账误差：每月 S$ 8000+ → 0
  · 客服响应：跨时区 12h → SGT 4h

现在我把这套系统外销给同行（5 年同行情谊价）：
  · Lite S$ 88/月 · Pro S$ 248/月 · 多店 quote
  · 启动期前 3 月 50% off · 数据迁移免费
  · 30 天无理由退款

WhatsApp 我聊：+65 9296 2667 · https://wa.me/6592962667
或回复这封邮件，我安排 30 分钟 demo。

— Joe Chow · Salon OS Founder
```

### EDM · English

```
Subject: Boss [name] — cut your monthly bookkeeping from 3 days to 30 mins?

I'm Joe Chow, owner of 17 salons across 5 SG brands.

Last year we spent 6 months migrating off mrrj/Chinese SaaS → our own platform. Result:
  · Monthly close: 3 days → 30 mins
  · IR8A year-end hell: 2 weeks → 1 click
  · Card-balance reconciliation gap: S$ 8000/mo → 0
  · Support response: 12h cross-timezone → 4h SGT

Now I'm offering the same platform to fellow SG salon owners:
  · Lite S$ 88/mo · Pro S$ 248/mo · Chain quote
  · First 50 customers: 3 months 50% off + free data migration
  · 30-day money back, no questions

WhatsApp me: +65 9296 2667 · https://wa.me/6592962667
Or reply for a 30-min live demo.

— Joe Chow · Salon OS
```

---

## §7 销售转化漏斗目标（首 90 天）

| 阶段 | 目标量 | 转化率 |
|---|---|---|
| Cold reach（WhatsApp + EDM） | 300 | — |
| 回复有兴趣 | 90 | 30% |
| 30 分钟 demo | 45 | 50% |
| 试用 7 天 | 25 | 55% |
| 付费签约 | 12 | 48% |
| 启动 90 天 ARR | ~ S$ 38k | — |

---

## §8 内容杠杆（Joe 个人品牌 → 漏斗顶端）

- **LinkedIn 长文**：「我用 5 年 mrrj 后为什么自建 SaaS · 6 个踩过的坑」
- **YouTube short**：「30 秒开单 vs mrrj 的 8 步操作」对比视频
- **行业群分享**：免费给 SG 美业老板做 1 小时「IR8A AIS 自动化」线上课，结尾 soft pitch
- **客户案例**（先用化名）：「某美业连锁集团 17 店 cutover 全过程」
