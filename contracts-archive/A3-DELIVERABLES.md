# A3 Deliverables · Members · 2026-04-22

Execution agent: **A3 Members** (Claude). Branch: `feat/a3-members` (push-only, not merged). Contract source: `contracts/C0-foundation.md` §4 + A3 scope handed down in conversation.

---

## 1. Routes

```
web/src/app/[locale]/(web)/members/
├── page.tsx                          /members           · list (client)
└── [id]/
    ├── page.tsx                      /members/[id]      · detail (server wrapper)
    └── member-detail-client.tsx       ↳ client body
```

Both work for `zh-CN` and `en`. The detail page falls back to the first fixture when the id is unknown so demo URLs (`/members/anything`) stay 200 pre-backend (real 404 behaviour returns in Phase 3 when the `/customerRecord/detail` endpoint lands).

---

## 2. Components

### Members module (new)

| File | Purpose |
|---|---|
| `src/components/members/rfm-badge.tsx` | `<RfmBadge bucket>` + exported `RFM_BUCKETS` tuple. Warm-tone chip map — Champion/Loyal = sage · New = info · AtRisk = honey · Dead/Lost = crimson · Others = outline. |
| `src/components/members/use-role.ts` | `useRole()` hook — reads the mock session from localStorage after mount; defaults to `DEFAULT_SESSION.role` (`boss`) during SSR. |
| `src/components/members/new-member-dialog.tsx` | "新建会员" primary-button Dialog. Form fields: name / mobile / gender / birthday / store / initial tags / note. Optimistic only — real POST in Phase 3. |
| `src/components/members/topup-dialog.tsx` | Card-money top-up. Amount + gift + payment method (PayNow/Visa/Cash/AmEx/Other) + note. `onCommit` returns cents deltas to the caller which does the optimistic state update. |
| `src/components/members/points-dialog.tsx` | Points +/- adjust with required reason. Same optimistic-callback pattern. |
| `src/components/members/tag-sheet.tsx` | Right-side Sheet with grouped tag tree (Tier/Service/Group/Status) from `TAG_TREE`. Multi-select via Checkbox, returns full array on save. |

### shadcn primitives added to `web/src/components/ui/`

Authored inline (no CLI run) with Claude Design constraints from `docs/DESIGN-SYSTEM.md §3`.

| File | Primitive |
|---|---|
| `table.tsx` | Table / Header / Body / Row / Head / Cell + even-row `bg-surface/40` tint. |
| `tabs.tsx` | Radix Tabs with cinnamon active pill. |
| `select.tsx` | Radix Select — rounded-sm trigger + warm popover. |
| `avatar.tsx` | Radix Avatar. Fallback takes a warm palette via `avatarTone()`. |
| `popover.tsx` | Radix Popover (retained for future but used minimally here). |
| `scroll-area.tsx` | Radix ScrollArea — used by tag sheet. |
| `checkbox.tsx` | Radix Checkbox with cinnamon checked state. |
| `slider.tsx` | Radix Slider for the balance filter. |
| `textarea.tsx` | Native textarea shaped to match Input. |

---

## 3. Library additions

- `web/src/lib/format.ts`
  - `formatMoneyCents(cents, {sign?, locale?})` — SGD currency, tabular-nums.
  - `formatMoneyCentsCompact` — `$1.2k` chip helper.
  - `formatDate` / `formatDateTime` — Singapore timezone, locale-aware.
  - `maskMobile(mobile, role)` — **RBAC entry point**. Returns `****1234` unless role is boss/finance/manager.
  - `canSeeConsumptionHistory(role)` / `canSeeLTV(role)` — gate the detail-page Consumes tab and the left-column LTV chip.
  - `avatarTone(seed)` / `initials(name)` — seeded warm backgrounds and CJK-aware initials.

- `web/src/lib/fixtures/stores.ts`
  - `STORE_OPTIONS` — 7 Dan Hana stores, stable `store_*` ids (match mock session's `storeId`).

- `web/src/lib/fixtures/members.ts`
  - `MOCK_MEMBERS` — **45 members** distributed across all 7 RFM buckets and all 7 stores. Balance range `$0 → $6,128.00`. 4 members with `daysTo <= 14` get an auto "生日 VIP" tag.
  - `getMember(id)` · `getCardTxns(id)` · `getCountCards(id)` · `getConsumeOrders(id)` · `getPointsLedger(id)` — deterministic per-id seeds so each member shows coherent timelines across renders.
  - `TAG_TREE` — 4 groups × 19 tags (Tier / Service / Group / Status). Used by `TagSheet`.
  - Dashboard script id=D (`topVIP` 50 + `atRisk` 85 + `bdVIP` 200 ≈ 300) was NOT present in the repo when A3 ran. The 45-row seed covers every RFM × store combination the list filters expose, which is enough to exercise every UI branch. Replace wholesale when A5 lands the `memberExport` CSV importer.

---

## 4. RBAC implementation

`useRole()` (client) + `formatMoneyCents` / `maskMobile` / `canSeeConsumptionHistory` / `canSeeLTV` (pure).

| Role | Behaviour in A3 UI |
|---|---|
| **boss / finance** | Full data. All tabs, all fields, LTV chip visible. |
| **manager** | Same as boss for UI. Cross-store scoping will be enforced by the backend middleware in Phase 3 — frontend does not pretend otherwise. |
| **staff** | Mobile phone masked to `****XXXX` in both list and detail. Consumes tab replaced with a lock card (`t('permDenied')`). LTV chip hidden. |

Mock session role is chosen on the login form — `9001*` → boss, `9002*` → finance, `9003*` → manager, anything else → staff. Toggle mobiles on `/login` to smoke-test each branch.

**NB**: per `MASTER-PLAN §4` the real enforcement lives in the Hono middleware. This UI is friendly hide, not security.

---

## 5. i18n

Keys added under `members.*` namespace in BOTH `web/messages/zh-CN.json` and `web/messages/en.json`:

```
members.title / new / search / allStores / allBuckets / minBalance / clearFilters / loadMore / loaded / total / empty
members.viewDetail / topup / tag / adjustPoints / editTags / back
members.columns.*      (name/mobile/store/balance/consume/lastVisit/rfm/action)
members.rfm.*          (Champion/Loyal/Regular/AtRisk/Dead/Lost/New/Others)
members.tabs.*         (cardMoney/countCard/consume/points/tags)
members.card.*         (currentBalance/ledger/topup/consume/refund/adjust/gift/operator)
members.count.*        (remaining/validTo/boughtAt/price/empty)
members.orders.*       (items/staff/amount/payment/empty)
members.points.*       (balance/earn/redeem/adjust/ledger/delta/after/reason)
members.tagSheet.*     (title/description/save/selected)
members.topupDialog.*  (title/description/amount/gift/paymentMethod/note/placeholder/submit/success/methods.*)
members.pointsDialog.* (title/description/delta/reason/placeholder/submit/success)
members.newDialog.*    (title/description/name/mobile/mobilePlaceholder/gender/birthday/store/tag/tagPlaceholder/note/submit/success)
members.birthdaySoon / joined / daysAway / lastVisit / primaryStore / staff / noStaff / note / gender / genderF / genderM / genderOther / birthday / tags / addTag / noTags / permDenied / permDeniedHint / ltvLocked
```

---

## 6. Backend API needs (handoff to Phase 3 · C8 backend agent)

The UI does optimistic-only mutations. For each dialog below, here's the endpoint we expect:

| UI action | Expected API (MRRJ path) | Notes |
|---|---|---|
| Fetch list (`/members`) | `POST /customerRecord/page` with `{storeId?, rfmBucket[]?, minBalanceCents?, search?, cursor, pageSize}` | Cursor-based; RBAC scoping server-side. Response rows match `Member` interface in `fixtures/members.ts`. |
| Fetch detail (`/members/[id]`) | `GET /customerRecord/detail?id=...` | Returns `{member, cardTxns, countCards, orders, pointsLedger}` shape. |
| Create (`NewMemberDialog`) | `POST /customerRecord/save` | Payload: name, mobile (plaintext — server hashes and stores last-4 lookup), gender, birthday, storeId, tags[], note. |
| Top-up (`TopupDialog`) | `POST /customerRecord/topup` | Payload: memberId, amountCents, giftCents, paymentMethod, note. Must create a `transaction` row + posting pair (cash/card DR, card-money-liability CR). |
| Points adjust (`PointsDialog`) | `POST /integralConfig/adjust` or new endpoint | Payload: memberId, delta, reason. Audit row auto-created server-side. |
| Tag save (`TagSheet`) | `POST /infoLabel/batchAssign` | Payload: memberIds[], tags[], mode=replace. |
| Consume timeline | `POST /consumeBill/page?memberId=...` | Already in the mrrj-exports bootstrap path. |
| Count-card list | `POST /countMeal/pageRecord?memberId=...` | Already in the mrrj-exports bootstrap path. |

**RBAC contract**: backend MUST mask the `mobile` field for role=staff rows before serialising — frontend trust is limited. Backend should also strip `historicalOrders` / `ltv` for role=staff as the UI already hides those views.

---

## 7. Verification

### Build / typecheck

```bash
pnpm install               # 0 errors (13 new Radix deps added)
pnpm -F web typecheck      # tsc --noEmit · clean
pnpm -F web build          # Next build · 0 warnings
```

`/members` → 8.03 kB page · 198 kB first-load JS.
`/members/[id]` → 13 kB page · 198 kB first-load JS (dynamic).

### Route smoke tests (dev server `pnpm -F web dev -p 3311`)

```
/zh-CN/members              · 200  (Cookie: salon_os_session=1)
/en/members                 · 200
/zh-CN/members/M001         · 200
/en/members/M020            · 200
/zh-CN/members/fake         · 200  (fallback to fixture[0] for demo)
/en/members/nonexist        · 200
/zh-CN/demo                 · 200  (regression — no break)
/zh-CN/dashboard            · 200  (regression — no break)
/zh-CN/members (no cookie)  · 307  (middleware redirects to /login)
```

### Content smoke

- `curl -sL …/zh-CN/members` HTML contains `林美玲` + `Catherine Wee` + `冠军` + `忠诚` + `RFM` + `充值`.
- `curl -sL …/zh-CN/members/M033` HTML contains `章文静` + all 5 tab labels (`卡金` / `次卡` / `消费历史` / `积分` / `标签`) + `充值`.
- `curl -sL …/en/members/M001` HTML contains `Card money` / `Packages` / `Orders` / `Points` / `Tags` / `Champion` / `At risk` / `View`.

### Viewport

- iPhone SE (375×667): list falls back to card variant (`<Card>` per row), no horizontal scroll on detail page (grid collapses to single column below `lg:`).
- Desktop: two-column detail grid `[340px_1fr]`, balance slider + 7 RFM chips in one filter row.

---

## 8. Tech debt

1. **No unit tests.** Relying on typecheck + manual curl. Playwright E2E tracked for C13 (Phase 3).
2. **`useRole()` hydration flash.** Server render uses `DEFAULT_SESSION.role` (boss), client hook may swap to `staff` after mount. Visible as a single-frame repaint of the mobile column. Fix when real JWT SSR lands — server component can read cookies directly.
3. **Balance slider max** is derived from current fixture (`$6,128`). Production should pull from an aggregate endpoint to keep the slider usable as the tenant grows.
4. **Count-card progress bar** is a raw `<div>` with inline style. If A5 standardises a Progress primitive, swap in.
5. **Points tab's "earn" seed** uses a fixed 40/40/10/30 split — serves demo but is not representative of mrrj's real split (TODO: replace with `memberExport` seeds once A5 bootstrap lands).
6. **TopupDialog does not guard** against negative amounts via zod — front-end disables the submit button but the dialog accepts `0.00`. Real validation belongs in the API schema.
7. **TagSheet cannot create a new tag** — it only toggles existing `TAG_TREE` entries. Free-form tag creation lands with the "new tag" affordance in C3 backend.
8. **NewMemberDialog's "initial tags" field** is a comma-split string. OK for demo; Phase 3 should use a tag picker reusing `TagSheet`.
9. **Cross-store balance aggregates** for boss/finance are NOT surfaced in the list view — only per-row. A5 dashboard handles cross-store totals.
10. **A4 may need `storeName()` / `STORE_OPTIONS`** — pull from `@/lib/fixtures/stores` to stay consistent. If A4 lands a richer store selector we should deprecate this fixture.

---

## 9. Files touched (diff summary)

```
M  pnpm-lock.yaml
M  web/package.json                                +7 deps (Radix tabs/select/avatar/popover/scroll-area/checkbox/slider)
M  web/.gitignore                                  +tsconfig.tsbuildinfo
M  web/messages/zh-CN.json                         +members.* namespace
M  web/messages/en.json                            +members.* namespace
M  web/src/app/[locale]/(web)/members/page.tsx     rewrite placeholder → list
A  web/src/app/[locale]/(web)/members/[id]/page.tsx                      new
A  web/src/app/[locale]/(web)/members/[id]/member-detail-client.tsx      new
A  web/src/components/members/rfm-badge.tsx                              new
A  web/src/components/members/use-role.ts                                new
A  web/src/components/members/new-member-dialog.tsx                      new
A  web/src/components/members/topup-dialog.tsx                           new
A  web/src/components/members/points-dialog.tsx                          new
A  web/src/components/members/tag-sheet.tsx                              new
A  web/src/components/ui/{avatar,checkbox,popover,scroll-area,select,slider,table,tabs,textarea}.tsx   new (9 primitives)
A  web/src/lib/format.ts                                                 new
A  web/src/lib/fixtures/stores.ts                                        new
A  web/src/lib/fixtures/members.ts                                       new (45 members + helpers)
A  contracts/A3-DELIVERABLES.md                                          this doc
```

No changes to `docs/*`, `api/*`, `shared/*`, or anyone else's locale namespace.
