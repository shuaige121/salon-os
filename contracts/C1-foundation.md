# Contract C1 · Web Foundation (Next.js 15 PWA)

**执行方**：Codex (background agent)
**工期估**：3-5 小时
**依赖**：C0 ✅ (monorepo + api 骨架已完成)
**上游真相源**：[`../docs/MASTER-PLAN.md`](../docs/MASTER-PLAN.md) — 读 §2 / §3 / §4 / §7 / §8 / §9 全文

---

## Scope

在 monorepo 根下的 `web/` 目录建 Next.js 15 PWA，作为后续 C2-C6 设计 Agent 的画布。**本合同只交付"空架子 + 可运行"**，不实现业务功能。

### 必须交付

1. **`web/` 初始化**
   - Next.js 15 App Router + TypeScript strict 模式
   - pnpm 加入 workspace (已有 `pnpm-workspace.yaml`)
   - `@opennextjs/cloudflare` 配置 CF Workers 构建
   - `web/wrangler.toml` 配 Worker 名 `salon-os-web`、Route `salon-os.leonardchow.work`

2. **Tailwind 4 + shadcn/ui**
   - Tailwind 4（新 `@theme` 语法）
   - shadcn/ui init（New York style · slate base）
   - 先拉 10 个基础组件：`button / input / label / card / dialog / dropdown-menu / sheet / sonner (toast) / form / separator`
   - Design tokens 在 `src/app/globals.css`（color / typography / spacing / radius）

3. **Route Group 分端**（MASTER-PLAN §3）
   ```
   web/src/app/[locale]/
     (web)/      桌面/平板 · 默认
       page.tsx            登录页 placeholder
       layout.tsx          含 sidebar (shadcn `sheet` + 菜单 stub)
       dashboard/page.tsx  placeholder
     (mobile)/   员工 PWA · /m/*
       m/
         layout.tsx        mobile-first · iPhone SE 375×667 优先
         page.tsx          员工主页 placeholder
         clock/page.tsx    打卡 placeholder
     (public)/   客户端 · /c/*
       c/
         layout.tsx        极简 · 无 sidebar
         page.tsx          客户主页 placeholder
   ```
   每页 placeholder 只需 `<h1>` + 说明文字 + 返回链接。

4. **next-intl 多语言**（MASTER-PLAN §7）
   - `src/i18n/routing.ts` 配 `locales: ['zh-CN', 'en', 'ms', 'ta']`, `defaultLocale: 'zh-CN'`
   - `src/i18n/request.ts`
   - `middleware.ts` 做 locale 检测 + 重定向
   - `messages/{zh-CN,en,ms,ta}.json` 先只含 `common.login`, `common.logout`, `common.cancel`, `nav.dashboard`, `nav.settings`（其他键交给 C2-C6 时扩展）
   - 用 `useTranslations` 在登录页和 sidebar 示范一次

5. **PWA 配置**
   - `next-pwa` 或等价 Workbox 方案
   - `public/manifest.json`（name: "Salon OS", short_name: "Salon", theme_color 配 design system）
   - icon placeholder (`public/icon-192.png`, `public/icon-512.png` — 用纯色 SVG 转 PNG 或占位灰方块即可)
   - apple-touch-icon

6. **Auth mock**
   - `src/lib/auth/mock.ts` — 假登录函数，localStorage 存 `{userId, role, storeId, entityIds, lang}`
   - `src/middleware.ts` 做基本 redirect（未登录 → `/login`）
   - role types: `'boss' | 'finance' | 'manager' | 'staff' | 'customer'`（见 MASTER-PLAN §4）
   - 真 JWT + WebAuthn 在 Phase 3（Backend 合同），本合同只 mock

7. **基础 layout shell**
   - `src/app/[locale]/(web)/layout.tsx`：left sidebar (desktop) / drawer (mobile) + top bar + content
   - iPhone SE (375×667) 不出横向滚动
   - 暗色模式支持（`next-themes`）

8. **类型共享**
   - 从 `shared/types/` 导入 domain types（`User`, `Role`, `Store`, `Entity` 先 stub 定义）
   - 如 `shared/` 还没内容，就在该合同里新建

### 验收标准

- [ ] `pnpm install` 全仓库无错
- [ ] `pnpm -F web build` 成功（`.vercel/output` 或 CF build 产物生成）
- [ ] `pnpm -F web dev` 启动 → `http://localhost:3000` 重定向到 `/zh-CN` → 登录页可见
- [ ] 切换到 `/en`, `/ms`, `/ta` 都能渲染（messages 至少有 common.login）
- [ ] `/m` 路径 iPhone SE viewport 不出横向滚动（Chrome devtools 验）
- [ ] `/c` 路径渲染客户端 placeholder
- [ ] shadcn Button / Dialog / Form 能正常渲染（写一个 demo 页 `/demo` 放所有基础组件，方便后续 C2-C6 参考）
- [ ] Lighthouse PWA audit ≥ 90（manifest + service worker + https 在 deploy 后）
- [ ] `wrangler deploy --dry-run` 通过（验证 CF 配置正确）

### 不做（留给后续合同）

- 真实业务页面（POS / 会员 / 员工 / 报表）→ C2-C6
- 真实 auth flow → Phase 3 backend
- 后端 API 对接 → 整个页面数据全用 mock/fixture
- i18n 4 语种全量翻译 → Phase 2.5（目前只需框架跑通 + 示范键）

---

## 产出物交接

交付完成后，在 `contracts/FOUNDATION-DELIVERABLES.md` 写：

- `web/` 目录结构 tree（3 层深）
- 已安装的 shadcn 组件清单
- `messages/` 键名命名规范
- Route group 的用法示例（给 C2-C6 参考）
- 已知 tech debt / TODO（如未做 icon real design）
- 部署命令 + URL

commit 信息格式：`feat(web): C1 foundation — {brief}`，一条一条小而清晰，不要巨型 commit。

全部完成在 `docs/PROGRESS.md` 里把 Phase 1 的 checkbox 勾上 + 更新 Changelog。

---

## 边界 / 约束

- **不要动 `api/`** — 已有骨架，C1 只建 `web/` 和补 `shared/`。
- **不要修改 `docs/MASTER-PLAN.md`** — 真相源只由 Joe 修。
- **不要 commit 任何凭据** — 无 `.env` 进 git；需要 secrets 只写 placeholder 到 `.env.example`。
- **凡遇决策模糊**（如 CSS 结构要不要用 CSS Modules）→ 选主流最轻量方案（答：Tailwind only，不用 CSS Modules），在 `FOUNDATION-DELIVERABLES.md` 记下决策。
- **push 前跑 `pnpm -F web build`** 确保能过编译。
