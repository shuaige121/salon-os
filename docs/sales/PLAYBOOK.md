# Salon OS · Sales Playbook

> Author: Joe Chow · Last updated: 2026-04-28
> 配套文档：`docs/sales/STRATEGY.md`（定价 / ICP / 异议） · `docs/PROGRESS.md`（功能真相）
> 销售联络号：WhatsApp +65 9296 2667 · https://wa.me/6592962667

---

## §1 Lead → 成交 7 步流程

| Step | 名称 | 关键动作 | 工具 / 模板 | SLA |
|---|---|---|---|---|
| 1 | **Lead 收集** | WhatsApp / EDM / 行业群 / 落地页 | `/sales` 落地页表单 + WA 链接 | 实时 |
| 2 | **首次破冰** | 自我介绍 + 痛点提问 | STRATEGY §6 模板 | 24h 内 |
| 3 | **资格确认 (BANT)** | 门店数 / 员工 / 现用软件 / 痛点 / 决策人 | qualify 5 问（见 §3） | 48h |
| 4 | **30 分钟 Demo** | 在线 Zoom / 现场上门 | 本文 §4 demo 脚本 | 一周内 |
| 5 | **试用 7 天** | 开 sandbox tenant + 模拟数据 | 启动期 50 客户内 | demo 当天开 |
| 6 | **报价 + 异议处理** | 推荐档位 + 折扣 + 合同要点 | STRATEGY §5 + 本文 §6 | 试用第 5 天前 |
| 7 | **签约 + Onboarding** | 合同 → 付款 → 数据迁移 → 培训 → 上线 | 本文 §7 | 14-30 天 |

---

## §2 Lead 评分（pull priority）

| 维度 | 高分 (3) | 中分 (2) | 低分 (1) |
|---|---|---|---|
| 门店数 | ≥ 4 | 2-3 | 1 |
| 现用 mrrj / 美客 / Excel | mrrj | 美客 / 博卡 | Excel only |
| 决策人参与 | 老板亲到 | 财务 / 店长 | 员工问 |
| 时间窗 | 月内决定 | Q 内 | 看看 |
| 月流水 | ≥ S$ 80k | S$ 30-80k | < S$ 30k |

> **总分 ≥ 11**：Joe 亲自 demo · 优先 Pro / Chain 档
> **8-10**：销售 demo · 推 Pro
> **≤ 7**：发自助试用链接 · 推 Lite · 30 天后再 follow

---

## §3 BANT 资格 5 问（首次 WhatsApp）

```
1. Boss 您家有几个 outlet？员工大概多少？
2. 现在用什么系统？（mrrj / 美客 / Square / Excel？）
3. 月度做账 / 跑 GST 大概几个人 × 几小时？
4. 您本人是负责拍板的吗？还是要老板娘 / 合伙人一起？
5. 如果合适，您预计多快可以试一下？月内 / Q 内？
```

> **5 问中拿到 4 个答案** → 进 demo · 拿不到 → 继续 nurture · 不要硬推

---

## §4 30 分钟 Demo 脚本

### 时间分配

| 段 | 时长 | 内容 |
|---|---|---|
| 0-3 min | 破冰 | Joe 自我介绍 · 17 店 · 客户简介 |
| 3-6 min | 痛点确认 | 复述客户的 3 个痛点 · 让他点头 |
| 6-22 min | 实操 demo | 5 个核心场景（见下） |
| 22-26 min | 价格 + 启动期优惠 | STRATEGY §2 · 锚定 Pro |
| 26-30 min | 异议 + close | 试用 / 签约下一步 |

### 核心 demo 5 场景（按这个顺序，Joe 实测最高转化）

#### 场景 1 · 30 秒开单 + 卡金核销（POS）

- 走 `/cashier`：选客户 → 选项目 → 用次卡核销 → 收款
- **对比 mrrj**：「你看 mrrj 这步要 8 次点击，我们 3 次」
- **强调**：iPad 横屏 + iPhone 都能开，店长出门也能远程看

#### 场景 2 · 卡金合同负债报表（财务痛点）

- 走 `/reports/card-liability`：看每月 negative balance trend、未核销卡金
- **强调**：「您每月对账丢的 S$ 8000 这个表 30 秒就告诉您是哪几张卡」
- ⚠ 注意：Phase 3 报表全套还在 ⏸ · demo 用真实 Dan Hana 数据脱敏看板（不要承诺所有 25 张报表都已上线 · 说 "Q3 全套上线"）

#### 场景 3 · GST F5 一键导 IRAS

- 走 `/reports/gst-f5`：选 quarter → 导 .xml
- **强调**：「这一步 mrrj 没有 · 您每季度财务手工拆 GST 的活 · 这个表替了」

#### 场景 4 · 员工提成 + 打卡（员工幸福度）

- 走 `/m/clock`（手机 PWA）：QR 扫一下 + GPS 验证 = clock in
- 切 `/m/payroll`：员工自己看本月提成、不用问财务
- **强调**：「员工自己查、店长少接 30 个微信问『我这个月提成多少』」

#### 场景 5 · 老板手机看仪表盘

- 切 iPhone 演示 `/dashboard`：今日营收 · 在班员工 · 卡金负债 · 异常告警
- **强调**：「您出国出差也能看 · WhatsApp 新投诉自动推您」
- ⚠ WhatsApp 推送目前是 mock · 说 "Q2 上线 Meta Cloud API"

### Demo 收尾标准话术

> 「Boss [姓]，今天看了 5 个场景 · 您觉得最戳您的是哪一个？」
> [听客户回答 · 对应放大]
> 「那我建议这样：今天我帮您开一个 7 天试用 · 把您 1 个店的真实数据导一部分进去 · 您让 1-2 个店长自己点点看 · 7 天后我们再 30 分钟过一遍要不要继续。中间任何问题 WhatsApp 我直接 · 不走客服。」

---

## §5 报价表（销售备查）

### 基础报价（年付价 · 月付加 25%）

| SKU | 月费 | 年付总额 | 启动期前 50 客户 |
|---|---|---|---|
| Lite | S$ 88 | S$ 1,056 | 首 3 月 S$ 44 = 实际首年 S$ 924 |
| Pro | S$ 248 | S$ 2,976 | 首 3 月 S$ 124 = 实际首年 S$ 2,604 |
| Chain (4-7 店) | quote · 起 S$ 588 | S$ 7,056 | quote |
| Chain (8+ 店) | quote · 通常 S$ 800-1500 | quote | quote |

### Add-on（不进档位 · 单独计费）

| 项 | 价格 | 备注 |
|---|---|---|
| 数据迁移（mrrj / 美客）| **启动期 50 客户内免费** · 之后 S$ 880 一次 | 含字段映射 + dual-run 1 周 |
| 远程 onboarding 培训 2h | Lite 加购 S$ 280 / Pro 含 / Chain 含半天 | — |
| 上门 onboarding（半日）| S$ 880（SG 本岛）| Chain 含 1 次 |
| WhatsApp Cloud API 接入代办 | S$ 480 一次 | Meta Business Suite 注册 + 模板报批 |
| 老 mrrj 数据归档 R2 | S$ 60/月 | 法务保留 |
| 自定义报表开发 | S$ 480/张起 | Chain 客户优先 |

### 折扣权限矩阵

| 折扣 | 销售可批 | Joe 批 |
|---|---|---|
| 启动期前 50 客户首 3 月 50% off | ✅ 自动 | — |
| 年付 9% 额外（叠加启动期）| ✅ 客户问 | — |
| 多店连锁包年 15% off | — | ✅ |
| 标杆案例换免费 6-12 月 | — | ✅ 限 5 家 |
| 转介绍奖（介绍 1 个签 Pro 以上）| ✅ 1 个月免费 | — |

---

## §6 合同模板要点（10 条 · 法务草签前 review）

1. **Service Term**：默认 12 个月；月付制可月底取消（30 天书面）
2. **Pricing**：货币 SGD · 不含 GST · 每年涨幅不超 CPI + 2%（保护客户长期）
3. **SLA**：
   - Pro / Chain：服务可用率 99.5% · WhatsApp 响应 12h（Pro）/ 4h（Chain）
   - Lite：邮件 48h · 不承诺 uptime SLA
4. **Data Ownership**：客户拥有所有数据；终止 30 天内 SQL dump + CSV 全量交付
5. **Data Residency**：所有数据存 Cloudflare SG 节点（+ 备份 R2 SG）· 不出境（PDPA 兼容）
6. **Refund**：30 天无理由全额退款（年付按月退）· 启动期客户附加迁移费不退（已交付）
7. **Confidentiality**：双向 NDA · 客户业务数据不用作训练或对外披露
8. **Liability Cap**：Salon OS 最大赔付 = 客户当年付款总额 · 不含 indirect / consequential
9. **Termination**：双方任一方书面 30 天通知 · 已付未用按月退
10. **Governing Law**：Singapore 法律 · SIAC 仲裁

> 草签件 Joe 留 4 版：Lite_v1.pdf · Pro_v1.pdf · Chain_v1.pdf · Pilot_Free.pdf。变更走 git 在 contracts/sales-templates/ 跟踪。

---

## §7 Onboarding 流程（签后 14-30 天）

| Day | 动作 | 谁 |
|---|---|---|
| D0 | 合同签 + 付款收 | 销售 + 财务 |
| D1 | 开 tenant + 发登录 | Joe / DevOps |
| D2-3 | 收老系统数据 export · 建字段映射表 | 销售 + 客户财务 |
| D4-7 | 数据迁移到 sandbox · 客户 review | 客户 |
| D8 | 远程培训 2h（Pro 含）/ 半日上门（Chain）| Joe + 销售 |
| D9-14 | dual-run（新旧并行）· daily 对账 | 客户 + Joe 群盯 |
| D15 | UAT 退出会议 · 老板签字 cutover | Joe |
| D16-21 | 1 周守望期 · WhatsApp 群随时响应 | Joe |
| D22+ | 转客户成功 · 月度 1 次 health check | Joe |

---

## §8 流失（churn）防御

| 信号 | 应对 |
|---|---|
| 连续 14 天 DAU < 1 | 销售 WhatsApp 主动问 |
| 月活店长 < 50% | 上门加培训（Chain 免费一次）|
| 拒续年付 | 提前 60 天打电话 + 老板深聊 30 分钟 |
| 投诉转抱怨 | Joe 亲下场 24h 内 |

---

## §9 销售工具清单（必须每周用）

- WhatsApp Business（专号）+ 模板批量发
- Notion CRM（lead 状态）· lead → demo → trial → close 看板
- Loom（demo 录屏发回放）
- Calendly（demo 自助预约 · 30 min slot）
- DocuSign / 简版 PDF 签约
- Zoom（远程 demo）
- Google Sheets（漏斗周报）

---

## §10 周例会（每周一 30 min）

- Lead 量 / 转化率 vs 上周
- Demo 转 trial 比例 + 流失客户原因
- 价格异议 top 3 + 异议处理优化
- 产品反馈给 Joe（功能优先级）
- 下周 demo 排期
