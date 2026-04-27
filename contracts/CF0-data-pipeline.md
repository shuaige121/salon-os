# CF0 · Data Pipeline(R2 + Worker native binding)

> **谁做**:Claude Opus(本次)或 Codex · 30-60 min · 1 个 agent
> **依赖**:无 · schema.sql 已 apply
> **为啥**:现在 wrangler d1 execute --file 慢到不能用(公网 SQL + D1 CPU limit)· 必须改成 native binding

## 目标

建一条 **R2 上传 → Worker 消费 → D1 native binding 写入** 的 pipeline · 同一套代码处理:
1. 一次性历史回填(本机生成 JSONL → R2)
2. 未来日增量(cron 02:00 SGT · 扫 R2 pending 目录 · 自动处理)
3. 手动补录(upload JSONL → 立刻 POST /ingest 触发)

## 要改的文件

```
api/src/index.ts            + /ingest POST endpoint
api/src/cron.ts             NEW · scheduled handler
api/src/ingest/             NEW 目录
  ├── types.ts              row 类型(Order / Customer / ...)
  ├── parse.ts              JSONL 解析 + schema mapping
  ├── validate.ts           FK + 必填 + 值域检查
  └── loader.ts             D1 batch writer(core)
api/wrangler.toml           + [triggers] crons + env.DB 已有
```

## 关键代码骨架

```ts
// api/src/ingest/loader.ts
export async function loadOrders(env: Env, rows: Order[]) {
  const stmt = env.DB.prepare(
    "INSERT OR REPLACE INTO txn_orders " +
    "(id, legacy_id, order_sn, entity_id, store_id, customer_id, cashier_id, operator_id, " +
    "legacy_operator_name, stylist_ids_json, kind, transaction_at, gross_cents, net_cents, " +
    "is_refund, payment_method_id, source, remarks) " +
    "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
  );

  // Batch in chunks of 100 to stay under D1 statement limits
  const CHUNK = 100;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const batch = rows.slice(i, i + CHUNK).map(r => stmt.bind(...toBind(r)));
    await env.DB.batch(batch);
  }
}

// api/src/cron.ts
export default {
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    const list = await env.IMPORTS.list({ prefix: "raw/pending/" });
    for (const obj of list.objects) {
      const text = await (await env.IMPORTS.get(obj.key))!.text();
      const rows = text.split("\n").filter(Boolean).map(JSON.parse);
      const kind = inferKind(obj.key);  // orders / customers / employees
      if (kind === "orders") await loadOrders(env, rows);
      // mv to processed/
      await env.IMPORTS.put(obj.key.replace("raw/pending/", "raw/processed/"), text);
      await env.IMPORTS.delete(obj.key);
    }
  }
};

// api/src/index.ts + /ingest POST (手动触发 cron 逻辑 · 过一遍 HMAC auth)
app.post("/ingest", async (c) => {
  const hdr = c.req.header("x-ingest-token");
  if (hdr !== c.env.INGEST_SECRET) return c.json({ error: "unauthorized" }, 401);
  // run same logic as cron
  ...
});
```

## 本机生成 JSONL(给 R2 上传用)

改造 `migration/transform/seed_data.py`:
- 不再输出 SQL · 输出 JSONL(每行 1 个 dict)
- 每文件 2000 行
- 路径:`migration/transform/out-jsonl/<table>/<NNN>.jsonl`
- 配套 `upload_to_r2.sh` 把 out-jsonl 推到 `salon-os-imports/raw/pending/<table>/<NNN>.jsonl`

## 验收标准

1. ✅ `api/src/cron.ts` 存在 + 在 wrangler.toml 注册 crons `"0 18 * * *"`(UTC 18:00 = SGT 02:00)
2. ✅ `api/src/ingest/loader.ts` 导出 `loadOrders/loadCustomers/loadEmployees`
3. ✅ `POST /ingest` endpoint 带 `x-ingest-token` header 通过
4. ✅ INGEST_SECRET 写成 wrangler secret(`wrangler secret put INGEST_SECRET`)
5. ✅ 部署后 `curl -X POST -H "x-ingest-token: ..." https://api.salonosg.com/ingest` 成功触发
6. ✅ 本地对一份 2000 行 JSONL 上传 + 触发 · D1 行数 +2000
7. ✅ 幂等测试:同一文件再上传一次 · D1 行数不变
8. ✅ 性能:单次 HTTP 调用(2000 行)< 3s 完成
9. ✅ commit:`api: add R2+cron ingest pipeline · native D1 binding`

## 验收命令

```bash
# 1. build + deploy
cd /mnt/d/claude-code-cli/wsl/projects/salon-os/api && pnpm run deploy

# 2. secret
echo "<random-32-hex>" | wrangler secret put INGEST_SECRET

# 3. upload sample
aws s3 cp test.jsonl s3://salon-os-imports/raw/pending/orders/test.jsonl --endpoint=https://<acct>.r2.cloudflarestorage.com

# 4. trigger
curl -X POST -H "x-ingest-token: <secret>" https://api.salonosg.com/ingest
```

## 非目标

- 不在本合同内处理 card_types / products / order_items(CF1 / C10 / C11 / C12 管)
- 不处理 JSONL 格式变化(上游 mrrj dump 格式固定)
- 不做 UI · 纯后台

## 接下来解锁

完成后 CF1 可以立刻跑(剩 400k 订单),也可以每周 run 一次同步 mrrj UI 导出的 Excel → JSONL → R2。
