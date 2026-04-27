# Contract CM1 · Scraper Endpoint Completion

**执行方**: 后续 agent (Codex 优先) · 非 Claude 主线
**工期**: ~2-3 小时
**依赖**: stores endpoint 已打通 (2026-04-22 `97d95c6`)

## 上下文 · 已知状态

✅ **已通**:
- Login: `POST /mrkj-auth-center/auth/loginApiV2/loginByPassWord` (form-urlencoded, md5 password)
- Auth headers: authorization=<JWT 无 Bearer> · api-store-id · store-id · api-userid · inner-app-id:10 · inner-client-id:1 · platform:1 · version:0.0.1 · versionhash:e603ffa8 · local-time · isadmin=""
- `stores` endpoint → `/store/getChainStoreInfo` · 17 家店全入 D1 `mrrj-salon` · `SELECT COUNT(*) FROM stores = 17`
- Response envelope `{code:"0", isSuccess:true, data, message, traceId}`
- fetchEndpoint 支持 3 种 data shape: `[...]` / `{records[], total}` / `{singleObj}`

❌ **待完善的 11 个 endpoint** (在 `scraper/src/mrrj.ts` `ENDPOINT_PATH`):

| endpoint | 当前 path (假设) | 需验证 / 修正 |
|---|---|---|
| members | `/customerRecord/page` | 真 path ? 字段映射 (mrrj → D1 members) |
| orders | `/consumeBillExport` | export 走文件下载 · 可能要换 `/consumeBill/page` |
| employees | `/employee/page` | 字段 |
| payments | `/moneyMealExport` | 卡金流水 · shape 未知 |
| refunds | `/salesReturnBillExport` | 同上 |
| commissions | `/commissionConfig/detail` | 单对象 · 已设 NON_PAGINATED |
| vouchers | `/coupon/getCouponsList` | 假设 |
| stocks | `/inventory/query` | 假设 |
| attendance | `/employeeFingerprint/attendanceLog/pageList` | 假设 |
| salaries | `/employee/settleSalary` | 可能不是 list endpoint |
| products | `/productExport` | export 走下载 |

## 你的任务

### 1. 再跑一次 Playwright tap 获取真实 response shape

```bash
cd ~/work/mrrj-migration
npx tsx scripts/tap-mrrj.ts
```
- 登录后**依次点菜单**: 会员 · 员工 · 单据→消费单 · 单据→充值单 · 单据→退款 · 次卡 · 优惠券 · 库存 · 考勤 · 方案→提成
- 每个等 3-5 秒让 XHR 加载
- 结束后 `/tmp/mrrj-api-capture.json` 有每个业务 endpoint 的真实 path + request body + response shape

### 2. 更新 `mrrj.ts` 的 `ENDPOINT_PATH`

根据 capture 里真实 URL 更新。特别注意:
- **分页参数名**: 是 `pageNum/pageSize` 还是 `page/limit` 还是 `current/size` — 看真实 request body
- **日期参数名**: `startDate/endDate` 还是 `start/end` 还是 `from/to` 还是 `beginTime/endTime`
- **storeId 参数位置**: body 还是 query
- **GET vs POST**: 更新 `POST_ENDPOINTS` set

### 3. 更新 `consumer.ts` 的字段映射

每个 `upsertXxx` 函数里 `getStr(r, "id", "...")` 的 fallback key list 要含真实字段名。目前基于 bundle 命名推测; 要按真实 response body 的 key 校准。

举例 · stores 已验证 · `/store/getChainStoreInfo` 返回字段:
- `storeId` → `stores.id`
- `storeName` → `stores.name`

其他需要从 capture 推:
- members: `mrrj id 字段名 ?` → `members.id` (可能是 memberId / customerId)
- orders: `orderSn / id / orderId` 哪个实际用?

### 4. 增量提交 · 每个 endpoint 一个 commit

```
git commit -m "feat(scraper): wire up members endpoint (real path+fields from tap)"
git commit -m "feat(scraper): wire up orders endpoint"
...
```

### 5. 每个 endpoint 验证

```bash
# trigger
curl -X POST https://salon-scraper.dinggege125.workers.dev/run \
  -H "Authorization: Bearer $CRON_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"full": true, "endpoint": "members"}'

# 等 30 秒
# 查 scrape_log (status=ok + record_count>0)
curl -H "Authorization: Bearer $API_KEY" https://salon-api.dinggege125.workers.dev/scrape/recent | jq '.data[0]'

# 查 D1
npx wrangler d1 execute mrrj-salon --remote --command "SELECT COUNT(*) FROM members"
```

## 成功标准

按 endpoint 检查:
- [ ] `members` · 至少 3 万+ 行入 D1
- [ ] `orders` · 至少 50 万+ 行 (558k 总量分批拉)
- [ ] `employees` · 350+ 行
- [ ] `payments` · 卡金流水有数
- [ ] `refunds` · 退款记录
- [ ] 剩余 6 个 endpoint scrape_log status=ok

## 边界

- **不改** scraper 外的任何文件 (api/ seed/ docs/ 都不动)
- **不 rotate secrets** · MRRJ_* 已设好
- **不 deploy production 大数据量** · 先测 1 店 1 day, ok 再全量

## 交付

- `contracts/CM1-DELIVERABLES.md` 汇报 11 endpoint 完成情况
- 每个 endpoint 的真实 path + payload shape 也写进 `docs/MRRJ-ENDPOINTS-REAL.md` (新建) 作参考

## 相关 PR 说明

完成后告知: `scrape_log` 全部 green · `/stats` total 接近 dashboard 数字 (35k members / 558k orders / 359 employees) · R2 `salon-import-backups/` 有 jsonl 归档分布。
