# C9 · Web Deploy(salonosg.com 根路径) ✅ 完成 2026-04-24

> **完成**:2026-04-24 · Version `9f6da17c-6f46-403f-b8ab-c70cf957524b`
> **URL**:`https://salonosg.com` + `https://www.salonosg.com` + backup `https://salon-os-web.dinggege125.workers.dev`
> **怎么做的**:`opennextjs-cloudflare build && wrangler deploy` · custom domain auto-bind · 137 static assets · Worker startup 41ms
> **部署范围**:C1 骨架 + C2/C3/C5/C6/C13 前端 5 模块 ~60 页 + 真 auth login 页

## Steps

```bash
cd /mnt/d/claude-code-cli/wsl/projects/salon-os/web

# 1. env var · 指 API 到 prod
echo "NEXT_PUBLIC_API_URL=https://api.salonosg.com" >> .env.production.local

# 2. build + deploy
pnpm run build
pnpm exec wrangler deploy

# 3. bind custom domain
curl -X PUT "https://api.cloudflare.com/client/v4/accounts/$CF_ACCOUNT_ID/workers/domains" \
  -H "Authorization: Bearer $CF_WORKER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"environment":"production","hostname":"salonosg.com","service":"salon-os-web","zone_id":"d144b5da330b588a5a666a41a6b9cc2b"}'

# 4. verify
curl -s -o /dev/null -w '%{http_code}' https://salonosg.com
```

## 验收

1. ✅ `https://salonosg.com` 200(2 级子域,Universal SSL 自动签)
2. ✅ 登录页渲染(bg + 表单 + 品牌色)
3. ✅ `/demo` QA 页打得开
4. ✅ PWA manifest + icons serve 正常
5. ✅ iPhone SE 375×667 不横向滚
6. ✅ commit:`web: deploy to salonosg.com · custom domain bound`

## 非目标

- 登录还是 mock(C8 未完)· 随便什么密码都进
- 不碰 C2-C6 的页面 · 仅 C1 的 scaffold 上线
