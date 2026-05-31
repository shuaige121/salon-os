# 合同 C5 · 支付接真 PSP(HitPay / Stripe)上线

> ⚠️ **前置依赖**:Joe 先选定 PSP 并开好商户账户、拿到 API 密钥。在这之前本合同无法执行(adapter 代码已就绪,只差真实凭据 + 配置 + 联调)。

## 必读环境(fresh agent 先照这做)
- 仓库(canonical):`/mnt/d/claude-code-cli/wsl/projects/salon-os`,支付逻辑在 `api/src/lean/routes.ts` 的 `registerPayments`。先读 `docs/HANDOFF.md` 与 `docs/SYSTEM-FUNCTIONALITY.md` §5。
- 运行栈 leonardpc(`ssh leopc`)`~/salon-run`。API 8787、web 3100、env 在 `~/salon-run/api/.dev.vars`。改 .dev.vars 后 restart salon-api。
- **绝不把任何 API 密钥/secret 打印、commit 或写入会被 git 跟踪的文件**;只写 `~/salon-run/api/.dev.vars`(不同步、不入库)。测试账号 `owner` / `Salonosg-2026`、`pos1` / `PosOne-Salon-2026`。

## 现状(已就绪,只差激活)
- `PaymentProvider` 接口 + 三适配器:`mock`(沙箱,默认)、`hitpay`(真实:`X-BUSINESS-API-KEY` 建 payment-request + HMAC-SHA256 验签)、`stripe`(真实:Checkout Session + `Stripe-Signature` 验签)。未配凭据时选这两个返 **501 PROVIDER_NOT_CONFIGURED**(不崩)。
- 链路:`POST /api/orders/:id/checkout {provider,method}` → adapter 建收款 → 返回 qr/url → 顾客付 → PSP 回调 `POST /api/webhooks/:provider` → 验签 → 写 posted payment → recalc → 自动结单。**幂等**(intent paid 早返 + `WHERE status='pending'` + `UNIQUE(provider,external_ref)`)。
- 收银 UI 已有“在线收款(扫码/卡/Atome)”按钮 + 轮询 + sandbox 模拟键(mock 时显示)。
- **CSP / webhook 可达性**:webhook 是公开端点(PSP 服务器调),需 leonardpc 的 `/api/webhooks/:provider` 能被公网访问(隧道/反代/公网域名)——上线前要解决可达性。

## 步骤
1. **配 env**(`~/salon-run/api/.dev.vars`,按所选 PSP):
   - HitPay:`PAYMENT_PROVIDER=hitpay`、`HITPAY_API_KEY=...`、`HITPAY_SALT=...`、`APP_BASE_URL=https://<公网域名>`、可选 `HITPAY_API_BASE`(sandbox 用 `https://api.sandbox.hit-pay.com/v1`)。
   - Stripe:`PAYMENT_PROVIDER=stripe`、`STRIPE_SECRET_KEY=...`、`STRIPE_WEBHOOK_SECRET=...`、`APP_BASE_URL=https://<公网域名>`。
   - restart salon-api。
2. **PSP 后台配 webhook**:回调地址填 `https://<公网域名>/api/webhooks/{hitpay|stripe}`;拿到 webhook secret/salt 回填 env。
3. **可达性**:让 leonardpc 的 8787(或经 web 3100 同源代理 `/api/webhooks/*`)能被 PSP 公网回调——用 Cloudflare Tunnel / 现成反代 / 公网域名(和 Joe 确认部署形态)。
4. **先 sandbox 联调**:用 PSP 的测试模式 + 小额,跑 checkout → 真扫/真付 → 看 webhook 到达 + 验签通过 + 订单自动 closed。
5. 验签失败/金额不符要返非 2xx 让 PSP 重投;确认幂等(重投不重复扣款/不重复结单)。

## 验证
- 真机:owner/pos1 收银台开单 → 在线收款选 PayNow/卡 → 用 PSP sandbox 完成支付 → 订单自动结单、`payments` 有 posted 行、`payment_intents` 状态 paid。
- 重投 webhook(PSP 后台 resend 或重复 curl)→ 不产生第二条 payment(幂等)。
- 验签:故意改签名/body → webhook 返 401/400,订单不动。
- **切回 mock**:测完若未正式上线,`PAYMENT_PROVIDER=mock` 恢复沙箱,避免误用真账户。

## 禁区 / 安全
- 密钥只进 `.dev.vars`,**绝不**打印/commit/回灌 canonical。
- 不弱化验签;不把 webhook 改成无验签放行。
- 真实收款是**对外、动钱**操作:每步先 sandbox,小额真测前与 Joe 确认。不 revert 别人改动。

## 完成标志
所选 PSP sandbox 端到端跑通(checkout→真付→webhook→自动结单)+ 幂等 + 验签拒绝验证通过;`SYSTEM-FUNCTIONALITY.md` §5 标注该 PSP 已接;Joe 确认可切真实模式上线。
