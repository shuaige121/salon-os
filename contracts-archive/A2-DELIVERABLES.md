# A2 Deliverables · Cashier + Schemes · 2026-04-22

Execution agent: **A2 Cashier + Schemes** (Claude).
Branch: `feat/a2-cashier-schemes` (do **not** merge to master yet).
Foundation consumed: [`FOUNDATION-DELIVERABLES.md`](./FOUNDATION-DELIVERABLES.md).

---

## 1. Route tree (new + touched)

```
web/src/app/[locale]/(web)/
├── cashier/
│   ├── page.tsx                       RSC shell · loads title + subtitle → CashierWorkspace
│   └── cashier-workspace.tsx          client · full POS workspace
└── schemes/
    ├── page.tsx                       RSC · redirect → /schemes/card-type
    ├── card-type/
    │   ├── page.tsx                   RSC shell
    │   └── card-type-client.tsx       CRUD (member card types)
    ├── times-card/
    │   ├── page.tsx
    │   └── times-card-client.tsx      CRUD (packs · services · validity)
    ├── commission/
    │   ├── page.tsx
    │   └── commission-client.tsx      CRUD (role × order type × rate bps)
    ├── integral/
    │   ├── page.tsx
    │   └── integral-client.tsx        CRUD (earn & redeem rules)
    ├── coupon/
    │   ├── page.tsx
    │   └── coupon-client.tsx          CRUD (discount / voucher / project kinds)
    └── gift/
        ├── page.tsx
        └── gift-client.tsx            CRUD (point-redeemable SKUs + stock)
```

All 8 new pages (/cashier + 6 scheme sub-pages + /schemes index redirect) render
on both `zh-CN` and `en`. Sidebar remains untouched — `cashier` and `schemes`
top-level entries were already present in `nav-items.ts`.

## 2. New components

```
web/src/components/
├── cashier/
│   ├── customer-search.tsx            search + profile panel · RFM tags
│   ├── service-picker.tsx             category pills + service grid
│   ├── cart.tsx                       line items · qty · employee chips
│   ├── employee-picker.tsx            max-2 staff dialog with 50/50 split badge
│   ├── doc-type-tabs.tsx              消费 / 充值 / 开卡 / 次卡销售
│   ├── summary-rail.tsx               subtotal / GST 9/109 / grand total
│   ├── payment-dialog.tsx             split-tender tab UI (6 methods)
│   ├── receipt-preview.tsx            thermal-style 40-col receipt
│   └── clock-qr-dialog.tsx            300×300 QR · rotate every 10 s · ATTENDANCE §10.1
└── schemes/
    ├── schemes-tabs.tsx               6-tab sub-nav (shared by all /schemes/*)
    ├── scheme-page-shell.tsx          header · filter · count · new button · RowActions helper + useDeleteConfirm hook
    └── confirm-delete-dialog.tsx      destructive confirm modal
```

## 3. New shadcn primitives (DESIGN-SYSTEM §3 compliant)

```
web/src/components/ui/
├── tabs.tsx                           accent bg · active state rounded-sm · cinnamon ring
├── select.tsx                         rounded-sm trigger · rounded-md content · cinnamon ring
├── popover.tsx                        rounded-md · warm border · shadow-md
└── table.tsx                          row border-b border-border/50 · 偶行 bg-surface/50 · header uppercase xs
```

No radius / shadow tokens invented — all pulled from `--radius-*` /
`--shadow-*` / `--color-*` in `globals.css`.

## 4. Mock data & persistence

```
web/src/lib/
├── money.ts                           formatCents · gstFromGrossCents (9/109) · parseDollarsToCents · formatBps
├── cashier/
│   └── types.ts                       CartLineItem · PaymentEntry · DocumentKind
├── mocks/
│   ├── cashier.ts                     20 customers · 15 services · 30 employees · searchCustomers()
│   └── schemes.ts                     defaults for all 6 schemes + storage key helper
└── schemes/
    └── store.ts                       useSchemeStore hook · localStorage-backed · event-broadcast between hooks
```

- **localStorage keys**: `salon_os:scheme:{slug}` · drop those to reset to fixture data.
- **Money**: every amount is cents (`number` for UI, BIGINT-ready for Worker writes).
- **GST**: tax-inclusive · `gross × 9 / 109` · matches MRRJ-REFERENCE §2.5.
- **Commission rates**: basis points · `600` = 6% (member) · `1000` = 10% (walk-in) per MASTER-PLAN §10.

## 5. i18n namespaces added

Under `messages/zh-CN.json` + `messages/en.json`:

```
cashier.*
  ├── title · subtitle · payNow · docKindHint
  ├── docType.* (label, consume, topup, open_card, times_card_sale)
  ├── customer.* (title, walkin, searchPlaceholder, empty, clear, balance,
  │               timesCard, timesUnit, lastVisit, tag.{champion|loyal|regular|
  │               atRisk|newbie|vip})
  ├── services.* (title, searchPlaceholder, empty, category.{all|haircut|color|
  │               perm|spa|nail|other})
  ├── cart.* (title, emptyTitle, emptyHint, decrement, increment, remove,
  │           pickEmployee, addEmployee)
  ├── employee.* (title, description, searchPlaceholder, empty, pickedCount,
  │               splitHint, cancel, confirm, role.*)
  ├── summary.* (subtotal, net, gst, grandTotal)
  ├── payment.* (+ method.*)
  ├── receipt.* (+ method.*)
  ├── clockQr.* (button, title, helper, rotate, qrAlt, close)
  └── toast.* (cartEmpty, paid)

schemes.*
  ├── common.* (filterPlaceholder, count, new, actions, active, inactive,
  │             outOfStock, empty, nameRequired, updated, created, deleted,
  │             cancel, save, delete.*)
  ├── tabs.* (card-type, times-card, commission, integral, coupon, gift)
  ├── cardType.* (+ col.*, dialog.*, field.*, perpetual)
  ├── timesCard.* (+ col.*, dialog.*, field.*)
  ├── commission.* (+ col.*, dialog.*, field.*, role.*, orderType.*, rateHint)
  ├── integral.* (+ col.*, dialog.*, field.*, earnRuleDesc, redeemDesc, redeemHint)
  ├── coupon.* (+ col.*, dialog.*, field.*, kind.*, valueHint.*, projectQty)
  └── gift.* (+ col.*, dialog.*, field.*)
```

No `common.*` was extended for business wording (safety rail from the spec).

## 6. Verification

```
pnpm install                     → ok
pnpm -F web typecheck            → 0 errors
pnpm -F web build                → 0 warnings · 155 kB first-load JS on heaviest page (/schemes/coupon)
curl /zh-CN/cashier  cookie=1    → 200
curl /en/cashier     cookie=1    → 200
curl /zh-CN/schemes  cookie=1    → 200 (307 → /schemes/card-type)
curl /en/schemes     cookie=1    → 200
curl /{zh-CN,en}/schemes/{card-type,times-card,commission,integral,coupon,gift} → all 200
curl /zh-CN/demo   cookie=1      → 200 (design regression clean)
pnpm -F web deploy:dry           → ok · 5.9 MB worker bundle (incl. qrcode lib) · gzip 1.1 MB
```

## 7. Known debt / TODO

1. **QR signature is a stub**. `payload = salonos://clock?sid=…&nonce=…&sig=stub`.
   Real HMAC signing must land alongside the `/attendance/qr-token` endpoint in
   C8 (backend auth).
2. **Mock persistence = localStorage**. Schemes survive page reload but not
   cross-device; clearing site data resets to fixture defaults. SWR/fetcher
   swap plan is documented inline in `lib/schemes/store.ts`.
3. **`/cashier` document kinds 充值/开卡/次卡销售 share the same cart UI** for
   now. Per-kind field diffs (top-up amount slider, card-type picker, pack
   picker) will be added once backend shapes are fixed.
4. **Receipt print** uses `window.print()` — browser print dialog, not
   hardware thermal ESC/POS. Real printer integration is a Phase 3 decision.
5. **No contract-level mutation for customer balance** on PayNow confirm — we
   only render a toast + reset cart. Backend `/orders POST` will do the real
   ledger post.
6. **Employee split is fixed 50/50** when 2 staff chosen. Custom split %
   support (e.g. 70/30) can ship later if a store needs it — for now MRRJ
   matched "one OR two service employees" shape.
7. **Worker bundle grew 0.5 MB** vs C1 baseline because of the `qrcode` lib.
   If size matters for Cloudflare Workers size limits, we can lazy-load the
   clock-qr-dialog via `dynamic()` — currently it ships in the main bundle
   but only triggers rendering when the user opens the dialog.

## 8. Backend API needs (for A-N Backend agent)

These are the endpoints the C5 / C2 backend should expose so A2 UI can stop
using fixtures. Shapes given as "HTTP verb + path + payload notes":

```
GET    /storeApp/customer/search?q={mobile|name}             — live fuzzy match · mirror MRRJ-REFERENCE §2.1
GET    /storeApp/service/list                                — 15 → N services · categories per dashboard

POST   /storeApp/order/consume                               — create consume order
       body: { customerId, lines[{ serviceId, quantity, employeeIds[] }], paymentEntries, docKind }
POST   /storeApp/order/topup                                 — charge card top-up
POST   /storeApp/order/openCard                              — new card + bind to customer
POST   /storeApp/order/timesCardSale                         — sell pack
GET    /storeApp/attendance/qrToken?posId                    — HMAC-signed payload · rotates every 10 s
POST   /storeApp/attendance/posHeartbeat                     — record POS public IP for join

GET    /storeApp/moneyMealScheme/page                        — card-type list
POST   /storeApp/moneyMealScheme/add / edit / delete
GET    /storeApp/countMeal/page                              — times-card list
POST   /storeApp/countMeal/add / edit / delete
GET    /storeApp/commissionConfig/detail
POST   /storeApp/commissionConfig/edit                       — bulk rates by role × orderType
GET    /storeApp/integralConfig/detail
POST   /storeApp/integralConfig/edit
GET    /storeApp/coupon/page
POST   /storeApp/coupon/add / edit / delete
GET    /storeApp/gift/page · gift/getNormalList
POST   /storeApp/gift/add / edit / delete
```

All money in cents (string BIGINT at the edge), bps for percentages, ISO 8601
timestamps, Asia/Singapore timezone for `orderDate` rendering.

## 9. Files touched (summary)

```
 web/package.json                                    +5 deps
 web/messages/zh-CN.json                             +cashier.* + schemes.* namespaces
 web/messages/en.json                                +cashier.* + schemes.* namespaces
 web/src/app/[locale]/(web)/cashier/page.tsx         replaced placeholder
 web/src/app/[locale]/(web)/cashier/cashier-workspace.tsx  (new)
 web/src/app/[locale]/(web)/schemes/page.tsx         redirect to /card-type
 web/src/app/[locale]/(web)/schemes/card-type/*      (new · 2 files)
 web/src/app/[locale]/(web)/schemes/times-card/*     (new · 2 files)
 web/src/app/[locale]/(web)/schemes/commission/*     (new · 2 files)
 web/src/app/[locale]/(web)/schemes/integral/*       (new · 2 files)
 web/src/app/[locale]/(web)/schemes/coupon/*         (new · 2 files)
 web/src/app/[locale]/(web)/schemes/gift/*           (new · 2 files)
 web/src/components/cashier/*                        (new · 9 files)
 web/src/components/schemes/*                        (new · 3 files)
 web/src/components/ui/{tabs,select,popover,table}.tsx   (new)
 web/src/lib/money.ts                                (new)
 web/src/lib/cashier/types.ts                        (new)
 web/src/lib/mocks/{cashier,schemes}.ts              (new)
 web/src/lib/schemes/store.ts                        (new)
```

Total: ~3,200 LOC added · ~20 LOC touched in existing files (package.json,
messages, one placeholder replaced).
