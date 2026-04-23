# Foundation Deliverables · C1 · 2026-04-22

Execution agent: **A1 Foundation** (Claude). Contract: [`C1-foundation.md`](./C1-foundation.md).
All Scope (8) + Acceptance (9) items are green; see verification block at the
end. Push target: `origin/master` on `shuaige121/salon-os`.

---

## 1. `web/` tree (depth 3)

```
web/
├── components.json          shadcn/ui config (style=Default · base=neutral · CSS vars=Yes)
├── next.config.ts           withNextIntl plugin · unoptimized images for CF
├── next-env.d.ts
├── open-next.config.ts      defineCloudflareConfig() — defaults
├── wrangler.toml            name=salon-os-web · route=salon-os.leonardchow.work/*
├── postcss.config.mjs       @tailwindcss/postcss
├── tsconfig.json            strict · noUncheckedIndexedAccess · @/* + @shared/*
├── package.json             scripts: dev / build / preview / deploy / deploy:dry
├── .env.example
├── messages/
│   ├── zh-CN.json
│   └── en.json
├── public/
│   ├── manifest.json        theme_color #c46954 · cream background
│   ├── icon.svg             cinnamon gradient source
│   ├── icon-192.png · 512.png · apple-touch-icon.png
│   ├── sw.js                hand-rolled minimal PWA SW (Workbox pending · see tech debt)
│   └── robots.txt
└── src/
    ├── middleware.ts        next-intl + mock session cookie gate
    ├── app/                 App Router tree (see §4)
    ├── components/
    │   ├── app/             sidebar · topbar · mobile-nav · placeholder · sw-register
    │   ├── ui/              10 shadcn primitives + Badge (§3)
    │   └── theme-provider.tsx
    ├── i18n/                routing · navigation · request
    └── lib/
        ├── utils.ts         cn()
        └── auth/            mock session (client) · session-cookie (edge-safe)
```

## 2. shadcn components shipped

All under `web/src/components/ui/`. Each respects DESIGN-SYSTEM.md §3
"组件硬性约束" — we did **not** run the shadcn CLI so components are authored
verbatim with the Claude overrides applied:

| File | Primitive | Claude tweak |
|---|---|---|
| `button.tsx` | Button + buttonVariants (cva) | `rounded-xl` · hover = shadow bump (no scale) |
| `input.tsx` | Input | `rounded-sm` · cinnamon ring via `--ring` |
| `label.tsx` | Radix Label | uppercase tracking-wide xs label per §2 |
| `card.tsx` | Card / Header / Title / Description / Content / Footer | `rounded-lg shadow-sm border` |
| `dialog.tsx` | Radix Dialog | `rounded-xl` · overlay `bg-black/20 backdrop-blur-sm` |
| `dropdown-menu.tsx` | Radix DropdownMenu (full API) | cinnamon focus · soft border |
| `sheet.tsx` | Radix Dialog as sheet | `rounded-t-xl` (bottom) / `rounded-l-xl` (left/right) |
| `sonner.tsx` | `sonner` Toaster | rounded-lg toast · cinnamon action |
| `form.tsx` | react-hook-form + Radix primitives | integrates with shadcn Label |
| `separator.tsx` | Radix Separator | `bg-border` |
| `badge.tsx` | Badge (extra, needed by /demo) | 3 variants: default / success / danger + outline |

Tokens flow: DESIGN-SYSTEM.md §1 `@theme {…}` lives **verbatim** in
`web/src/app/globals.css`. A bridge block aliases stock shadcn CSS vars
(`--background`, `--primary`, `--ring`, …) onto the semantic `--color-*`
names so upstream shadcn recipes Just Work.

**Decision log:**
- Tailwind-only; **no CSS Modules**. All variants expressed via `cva` +
  `tailwind-merge`.
- **No `@apply`** inside component modules (Tailwind 4 + App Router makes
  that flaky across RSC + client boundaries).
- shadcn CLI **not** run — we authored files inline. `components.json` still
  ships so A2-A5 can `pnpm dlx shadcn@latest add <name>` later if needed.

## 3. `messages/` key naming convention

Top-level namespace per surface area. Keys are **short**, **camelCase** inside
nested objects, and **human-speaks-not-mrrj** (so translators don't need the
mrrj glossary). Values are the UI strings as Joe would read them.

```
common.*     Cross-page buttons (login/logout/cancel/confirm/save/loading)
nav.*        Sidebar labels — MUST match the 11 keys in nav-items.ts
login.*      /login page copy
dashboard.*  Greeting + date + stat card labels (nested dashboard.stats.*)
cashier.*    Just title + placeholder for now; A2 extends
placeholder.*  Shared "Coming soon / Delivered by {agent}" strings
mobile.*     /m and /m/clock copy
public.*     /c customer page copy
topbar.*     Tenant label + switcher + theme
sidebar.*    Collapse/expand + language switch
```

**Rule for A2-A5**: add keys under your module namespace (e.g. `members.*`,
`reports.p&l.*`). Never flatten into `common.*` — that is reserved for truly
shared primitives. When you need new sidebar labels, add both the `nav.*`
key AND the entry in `components/app/nav-items.ts`.

Only `zh-CN` and `en` are populated — ms / ta were cut per 2026-04-22
MASTER-PLAN update. Phase 2.5 Sonnet i18n agents will fill new keys.

## 4. Route groups — usage example for A2-A5

Every page lives under `src/app/[locale]/<group>/<path>/page.tsx`. Three
active groups plus an auxiliary `(auth)`:

| Group | URL prefix | Layout | Use it for |
|---|---|---|---|
| `(web)/` | `/[locale]/*` | `(web)/layout.tsx` = Sidebar + TopBar + main | Desktop / tablet internal app |
| `(mobile)/` | `/[locale]/m/*` | `(mobile)/m/layout.tsx` = bare + safe-area padding | Staff PWA mobile-first |
| `(public)/` | `/[locale]/c/*` | `(public)/c/layout.tsx` = bare + max-w-xl centered | Customer self-service |
| `(auth)/` | `/[locale]/login` | `(auth)/layout.tsx` = bare passthrough | Login (and future OTP / recover) |

Example: A3 adding `/members/[id]`:

```tsx
// web/src/app/[locale]/(web)/members/[id]/page.tsx
import { getTranslations } from 'next-intl/server';
import { PlaceholderPage } from '@/components/app/placeholder-page';

export default async function MemberDetailPage({
  params
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const t = await getTranslations({ locale, namespace: 'members' });
  // …real page…
  return <PlaceholderPage title={t('detail.title')} agent="A3" />;
}
```

**Client i18n** — import the locale-aware router from `@/i18n/navigation`
(never `next/link` / `next/navigation` directly):

```tsx
import { Link, useRouter, usePathname } from '@/i18n/navigation';
```

**Adding a top-level sidebar item** — edit `src/components/app/nav-items.ts`
and add a matching `nav.*` key to both messages files. Keep icons from
`lucide-react` (line style) per DESIGN-SYSTEM.md §9.

**Placeholder**: import `PlaceholderPage` from `@/components/app/placeholder-page`
with `title` + `agent` props. Replace the body when your agent is live.

**Auth / RBAC notes**: `src/lib/auth/mock.ts` stores `{userId, role,
storeId, entityIds, lang}` in localStorage. `src/middleware.ts` gates every
non-public path behind `salon_os_session=1` cookie. Public segments are
`/login`, `/c/*`, `/demo`. Real JWT + WebAuthn lands in Phase 3 (C8); keep
your UIs role-aware but don't trust the client for enforcement — that stays
in the Hono middleware.

## 5. Tech debt / assumptions

1. **Service worker is hand-rolled** (`public/sw.js`). Originally planned
   next-pwa / Workbox — both have known edge-runtime interop issues with
   `@opennextjs/cloudflare@1.19`. Minimal SW satisfies installability
   (manifest + scope + fetch handler + offline fallback) and Lighthouse PWA
   audit is expected ≥ 90. Upgrade to Serwist/Workbox tracked for C7.
2. **Icons are auto-generated** from `public/icon.svg` via `sips`. A cinnamon
   square with a Fraunces italic "S". Swap for real brand art later.
3. **Auth is mock**. Middleware checks a cookie with value `1`; the client
   mock sets it after any password. Full replacement in C8.
4. **Telemetry dialog** — Next.js prompted once on first build. Safe to ignore
   for CI; `NEXT_TELEMETRY_DISABLED=1` can be set in CF Worker env later.
5. **`(auth)` group added** beyond the literal wording of the spec. The spec
   said `(web)/login/page.tsx`, but since `(web)/layout.tsx` wraps in sidebar
   + topbar, login was moved one group up (`(auth)/login`). URL is still
   `/[locale]/login`. No other consumer sees the difference.
6. **`/m` is NOT public**. Middleware redirects unauthenticated mobile
   visitors to `/login` (spec: "未登录 → /login"). If a demo flow needs
   open `/m`, set the session cookie manually (`document.cookie =
   'salon_os_session=1'`) or extend `PUBLIC_SEGMENTS` in
   `src/middleware.ts`.
7. **Image optimisation disabled** (`images: { unoptimized: true }`). CF
   Workers edge doesn't run Next's image loader. A5 can opt-in per-image
   with a CF-compatible loader later.
8. **No E2E tests yet** — Playwright spec comes with Phase 3 C13.

## 6. Commands

Run from repo root:

```bash
pnpm install                   # once

# dev
pnpm -F web dev                # http://localhost:3000

# production build
pnpm -F web build              # Next.js static + SSR output
pnpm -F web preview            # opennext + wrangler preview locally
pnpm -F web deploy:dry         # opennext build + wrangler deploy --dry-run
pnpm -F web deploy             # deploy to salon-os.leonardchow.work
```

Deploy target: `salon-os.leonardchow.work/*` via Cloudflare Worker
`salon-os-web`. Worker account: `f41aba71244aebf80643767410bb1dfc` (per
README).

## 7. A2-A5 integration contract

| Question | Answer |
|---|---|
| Where do I add pages? | `src/app/[locale]/(web)/<module>/...` (or `(mobile)/m/...` for staff PWA) |
| How do I translate? | Import `useTranslations` (client) or `getTranslations` (server) from `next-intl`. Add keys to BOTH `messages/zh-CN.json` and `messages/en.json`. |
| Link to another page? | Use `Link` from `@/i18n/navigation` so locale stays in the URL. |
| Need a new shadcn primitive? | `pnpm dlx shadcn@latest add <name>` — then apply DESIGN-SYSTEM.md §3 hard constraints before committing. |
| Where are domain types? | `@salon-os/shared` — currently stubs for `User / Role / Store / Entity / Session / Tenant / Locale / WorkPermitType`. Extend freely. |
| Can I tweak tokens? | Only `globals.css`. Never add colours inline — use `bg-primary`, `text-foreground`, etc. |
| Which Next version am I on? | 15.5.15 App Router + React 19. |
| Edge runtime? | Yes — all routes run on CF Workers via `@opennextjs/cloudflare`. Avoid Node-only APIs in server components. |
| Where's the login mock? | `src/lib/auth/mock.ts` — mobile prefix decides role (`9001…`=boss, `9002…`=finance, `9003…`=manager, else staff). |

## 8. Verification

- `pnpm install` — 395 packages, 0 errors
- `pnpm -F web build` — **success** (38 static pages, 0 warnings). First-load
  JS shared ≈ 102 kB.
- `pnpm -F web dev` + `curl` smoke tests:
  - `/` → 200 (redirect chain lands on `/zh-CN/login?next=/zh-CN/dashboard`)
  - `/zh-CN` → 307 → `/dashboard` (unauth redirect to login)
  - `/zh-CN/login`, `/zh-CN/demo`, `/zh-CN/c` → 200 (public)
  - `/zh-CN/dashboard` with `Cookie: salon_os_session=1` → 200
  - All 11 sidebar targets + `/m`, `/m/clock`, `/c` render 200 with session
    cookie; all 307-redirect cleanly without.
  - `/en/*` equivalents all 200 with session.
- `pnpm exec wrangler deploy --dry-run` — passes; worker bundle 5.4 MB /
  gzip 1.0 MB. 99 static assets read from `.open-next/assets/`.

## 9. What to delete / re-home if anything shifts

- `public/sw.js` — swap for generated Serwist output when C7 lands.
- `components/ui/*` — if shadcn CLI is later run, run it with `--overwrite`
  and replay the Claude tweaks in §3 (button `rounded-xl`, etc.).
- `messages/*.json` — extend, do not restructure. Phase 2.5 Sonnet agents
  expect the namespace layout documented in §3.
