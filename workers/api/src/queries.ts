// Schema source: /home/leonard/salon-workers/scraper/migrations/0001_init.sql.
// Derived from /mnt/c/Users/LEONARD/Desktop/salon-system/02-schema/SCHEMA.sql.
// Dashboard shape source: /tmp/mrrj/dashboard_data.json. Inferred fields include
// employee cost/profit and RFM labels because the D1 schema stores normalized rows.
import type { EmployeeSummary, Env, Overview, StoreSummary } from "./types";

const HEALTH_SQL = "SELECT COUNT(*) AS count FROM members WHERE deleted_at IS NULL";

const OVERVIEW_COUNTS_SQL = `
SELECT
  (SELECT COUNT(*) FROM members WHERE deleted_at IS NULL) AS totalMembers,
  (SELECT COUNT(*) FROM transactions WHERE deleted_at IS NULL) AS totalOrders,
  (SELECT COALESCE(SUM(paid_balance + gift_balance), 0) FROM balances WHERE deleted_at IS NULL) AS totalBalanceCents,
  (SELECT COALESCE(SUM(net_amount), 0) FROM transactions WHERE deleted_at IS NULL AND "TEXT" IN ('topup', 'open_card')) AS totalChargeCents,
  (SELECT COUNT(*) FROM members WHERE deleted_at IS NULL AND last_visit_at >= datetime('now', '-30 days')) AS active30,
  (SELECT COUNT(*) FROM members WHERE deleted_at IS NULL AND last_visit_at >= datetime('now', '-365 days')) AS active365,
  (SELECT COUNT(*) FROM members WHERE deleted_at IS NULL AND (last_visit_at IS NULL OR last_visit_at < datetime('now', '-365 days'))) AS dormantCount,
  (SELECT COUNT(*) FROM stores WHERE deleted_at IS NULL) AS storeCount,
  (SELECT COUNT(*) FROM employees WHERE deleted_at IS NULL) AS employeeCount,
  (SELECT COUNT(DISTINCT employee_id) FROM contracts WHERE deleted_at IS NULL AND status <> 'void') AS withSalaryCount,
  (SELECT COUNT(*) FROM (SELECT m.id FROM members m JOIN balances b ON b.member_id = m.id AND b.deleted_at IS NULL WHERE m.deleted_at IS NULL GROUP BY m.id HAVING SUM(b.paid_balance + b.gift_balance) > 0 ORDER BY SUM(b.paid_balance + b.gift_balance) DESC LIMIT 50)) AS topVIPCount,
  (SELECT COUNT(*) FROM (SELECT m.id FROM members m JOIN balances b ON b.member_id = m.id AND b.deleted_at IS NULL WHERE m.deleted_at IS NULL AND (m.last_visit_at IS NULL OR m.last_visit_at < datetime('now', '-180 days')) GROUP BY m.id HAVING SUM(b.paid_balance + b.gift_balance) >= 100000)) AS atRiskCount,
  (SELECT COUNT(*) FROM (SELECT m.id FROM members m JOIN balances b ON b.member_id = m.id AND b.deleted_at IS NULL WHERE m.deleted_at IS NULL AND m.birthday IS NOT NULL AND m.consume_count >= 5 GROUP BY m.id HAVING SUM(b.paid_balance + b.gift_balance) > 0)) AS bdVIPCount
`;

const MONTHLY_ORDER_COUNTS_SQL = `
SELECT substr(transaction_at, 1, 7) AS month, COUNT(*) AS count
FROM transactions
WHERE deleted_at IS NULL
GROUP BY substr(transaction_at, 1, 7)
ORDER BY month
`;

const PAYMENT_VARIANTS_SQL = `
SELECT pm.display_name AS name, COUNT(*) AS count
FROM transaction_payments tp
JOIN payment_methods pm ON pm.id = tp.payment_method_id
WHERE tp.deleted_at IS NULL AND pm.deleted_at IS NULL
GROUP BY pm.display_name
ORDER BY count DESC
LIMIT 50
`;

const RFM_BUCKETS_SQL = `
WITH rfm AS (
  SELECT
    m.id,
    CAST(julianday('now') - julianday(COALESCE(m.last_visit_at, m.created_at)) AS INTEGER) AS recency,
    COUNT(t.id) AS frequency,
    COALESCE(SUM(t.net_amount), 0) AS monetary
  FROM members m
  LEFT JOIN transactions t ON t.member_id = m.id AND t.deleted_at IS NULL AND t.status = 'posted'
  WHERE m.deleted_at IS NULL
  GROUP BY m.id
)
SELECT
  CASE
    WHEN recency <= 30 AND frequency >= 8 AND monetary >= 100000 THEN 'Champion'
    WHEN recency <= 90 AND frequency >= 5 THEN 'Loyal'
    WHEN recency <= 180 AND frequency >= 2 THEN 'Regular'
    WHEN recency <= 365 THEN 'AtRisk'
    WHEN frequency = 0 THEN 'New'
    WHEN recency <= 730 THEN 'Lost'
    ELSE 'Dead'
  END AS bucket,
  COUNT(*) AS count
FROM rfm
GROUP BY bucket
`;

const STORES_SQL = `
WITH payment_rank AS (
  SELECT
    tp.store_id,
    pm.display_name,
    ROW_NUMBER() OVER (PARTITION BY tp.store_id ORDER BY COUNT(*) DESC, pm.display_name) AS rn
  FROM transaction_payments tp
  JOIN payment_methods pm ON pm.id = tp.payment_method_id
  WHERE tp.deleted_at IS NULL AND pm.deleted_at IS NULL
  GROUP BY tp.store_id, pm.display_name
),
store_tx AS (
  SELECT
    store_id,
    COUNT(*) AS orders,
    SUM(CASE WHEN "TEXT" = 'consume' THEN net_amount ELSE 0 END) AS consumeRevenueCents,
    SUM(CASE WHEN "TEXT" = 'topup' THEN net_amount ELSE 0 END) AS topupRevenueCents,
    SUM(CASE WHEN "TEXT" = 'package_sale' THEN net_amount ELSE 0 END) AS packageSaleCents,
    SUM(CASE WHEN "TEXT" = 'open_card' THEN net_amount ELSE 0 END) AS openCardCents,
    SUM(CASE WHEN "TEXT" IN ('card_refund', 'package_refund', 'sales_return') THEN net_amount ELSE 0 END) AS refundsCents,
    SUM(net_amount) AS grossRevenueCents,
    COUNT(DISTINCT date(transaction_at)) AS activeDays,
    MAX(day_count) AS maxDay
  FROM (
    SELECT t.*, COUNT(*) OVER (PARTITION BY t.store_id, date(t.transaction_at)) AS day_count
    FROM transactions t
    WHERE t.deleted_at IS NULL
  )
  GROUP BY store_id
),
store_balances AS (
  SELECT
    m.store_id,
    COUNT(DISTINCT m.id) AS memberCount,
    SUM(COALESCE(b.paid_balance, 0) + COALESCE(b.gift_balance, 0)) AS memberBalanceCents,
    SUM(CASE WHEN m.last_visit_at IS NULL OR m.last_visit_at < datetime('now', '-365 days') THEN COALESCE(b.paid_balance, 0) + COALESCE(b.gift_balance, 0) ELSE 0 END) AS dormantBalanceCents
  FROM members m
  LEFT JOIN balances b ON b.member_id = m.id AND b.deleted_at IS NULL
  WHERE m.deleted_at IS NULL
  GROUP BY m.store_id
)
SELECT
  s.name,
  COALESCE(st.orders, 0) AS orders,
  COALESCE(st.consumeRevenueCents, 0) AS consumeRevenueCents,
  COALESCE(st.topupRevenueCents, 0) AS topupRevenueCents,
  COALESCE(st.packageSaleCents, 0) AS packageSaleCents,
  COALESCE(st.openCardCents, 0) AS openCardCents,
  COALESCE(st.refundsCents, 0) AS refundsCents,
  COALESCE(st.grossRevenueCents, 0) AS grossRevenueCents,
  COALESCE(sb.memberCount, 0) AS memberCount,
  COALESCE(sb.memberBalanceCents, 0) AS memberBalanceCents,
  COALESCE(sb.dormantBalanceCents, 0) AS dormantBalanceCents,
  CASE WHEN COALESCE(sb.memberBalanceCents, 0) = 0 THEN 0 ELSE ROUND(sb.dormantBalanceCents * 100.0 / sb.memberBalanceCents, 1) END AS dormantPct,
  COALESCE(st.maxDay, 0) AS maxDay,
  COALESCE(st.activeDays, 0) AS activeDays,
  pr.display_name AS topPayment
FROM stores s
LEFT JOIN store_tx st ON st.store_id = s.id
LEFT JOIN store_balances sb ON sb.store_id = s.id
LEFT JOIN payment_rank pr ON pr.store_id = s.id AND pr.rn = 1
WHERE s.deleted_at IS NULL
ORDER BY grossRevenueCents DESC
`;

const EMPLOYEES_BASE_SQL = `
WITH line_revenue AS (
  SELECT
    COALESCE(tli.performed_by_employee_id, tli.sold_by_employee_id) AS employee_id,
    COUNT(*) AS serviceOrders,
    SUM(tli.final_amount) AS serviceRevenueCents
  FROM transaction_line_items tli
  JOIN stores s ON s.id = tli.store_id
  WHERE tli.deleted_at IS NULL
    AND tli.status = 'active'
    AND (?1 IS NULL OR s.name = ?1)
  GROUP BY COALESCE(tli.performed_by_employee_id, tli.sold_by_employee_id)
),
created AS (
  SELECT
    cashier_employee_id AS employee_id,
    COUNT(*) AS createOrders,
    SUM(net_amount) AS createAmountCents
  FROM transactions t
  JOIN stores s ON s.id = t.store_id
  WHERE t.deleted_at IS NULL
    AND cashier_employee_id IS NOT NULL
    AND (?1 IS NULL OR s.name = ?1)
  GROUP BY cashier_employee_id
),
refunds AS (
  SELECT
    cashier_employee_id AS employee_id,
    COUNT(*) AS refundTouches
  FROM transactions t
  JOIN stores s ON s.id = t.store_id
  WHERE t.deleted_at IS NULL
    AND "TEXT" IN ('card_refund', 'package_refund', 'sales_return')
    AND cashier_employee_id IS NOT NULL
    AND (?1 IS NULL OR s.name = ?1)
  GROUP BY cashier_employee_id
),
pay AS (
  SELECT
    c.employee_id,
    MAX(c.base_salary) AS monthlyBaseCents,
    SUM(pl.base_salary + pl.service_commission + pl.product_commission + pl.card_commission + pl.package_commission + pl.bonus_amount - pl.deduction_amount) AS monthlyTotalCostCents
  FROM contracts c
  LEFT JOIN payroll_lines pl ON pl.employee_id = c.employee_id AND pl.deleted_at IS NULL
  WHERE c.deleted_at IS NULL
  GROUP BY c.employee_id
)
SELECT
  e.full_name AS name,
  GROUP_CONCAT(DISTINCT s.name) AS storesCsv,
  COALESCE(lr.serviceOrders, 0) AS serviceOrders,
  COALESCE(lr.serviceRevenueCents, 0) AS serviceRevenueCents,
  COALESCE(c.createOrders, 0) AS createOrders,
  COALESCE(c.createAmountCents, 0) AS createAmountCents,
  COALESCE(r.refundTouches, 0) AS refundTouches,
  p.monthlyBaseCents,
  p.monthlyTotalCostCents,
  CASE WHEN p.monthlyTotalCostCents IS NULL THEN NULL ELSE p.monthlyTotalCostCents * 36 END AS estTotalCost3yCents,
  CASE WHEN p.monthlyTotalCostCents IS NULL THEN NULL ELSE COALESCE(lr.serviceRevenueCents, 0) - p.monthlyTotalCostCents * 36 END AS profit3yCents,
  CASE WHEN p.employee_id IS NULL THEN 0 ELSE 1 END AS hasSalary
FROM employees e
JOIN stores s ON s.id = e.store_id
LEFT JOIN line_revenue lr ON lr.employee_id = e.id
LEFT JOIN created c ON c.employee_id = e.id
LEFT JOIN refunds r ON r.employee_id = e.id
LEFT JOIN pay p ON p.employee_id = e.id
WHERE e.deleted_at IS NULL
GROUP BY e.id
HAVING (?2 IS NULL OR (?2 = 'nosal' AND hasSalary = 0) OR (?2 = 'profit' AND profit3yCents > 0) OR (?2 = 'loss' AND profit3yCents < 0))
ORDER BY serviceRevenueCents DESC
LIMIT ?3
`;

const TOP_MEMBERS_SQL = `
SELECT m.id, m.full_name AS name, m.phone_e164 AS mobile, s.name AS store,
       SUM(b.paid_balance + b.gift_balance) AS balanceCents,
       m.consume_count AS consumeCount, substr(m.last_visit_at, 1, 10) AS lastVisit
FROM members m
JOIN stores s ON s.id = m.store_id
JOIN balances b ON b.member_id = m.id AND b.deleted_at IS NULL
WHERE m.deleted_at IS NULL
GROUP BY m.id
HAVING SUM(b.paid_balance + b.gift_balance) > 0
ORDER BY balanceCents DESC
LIMIT ?1
`;

const AT_RISK_SQL = `
SELECT m.id, m.full_name AS name, m.phone_e164 AS mobile, s.name AS store,
       SUM(b.paid_balance + b.gift_balance) AS balanceCents,
       CAST(julianday('now') - julianday(COALESCE(m.last_visit_at, m.created_at)) AS INTEGER) AS daysAway
FROM members m
JOIN stores s ON s.id = m.store_id
JOIN balances b ON b.member_id = m.id AND b.deleted_at IS NULL
WHERE m.deleted_at IS NULL
GROUP BY m.id
HAVING balanceCents >= ?1 AND daysAway >= ?2
ORDER BY balanceCents DESC
LIMIT 500
`;

const BIRTHDAY_SQL = `
SELECT m.id, m.full_name AS name, m.phone_e164 AS mobile, s.name AS store,
       CAST((julianday(date(strftime('%Y', 'now') || '-' || strftime('%m-%d', m.birthday))) - julianday(date('now')) + 366) % 366 AS INTEGER) AS daysTo,
       m.consume_count AS consumeCount,
       SUM(COALESCE(b.paid_balance, 0) + COALESCE(b.gift_balance, 0)) AS balanceCents
FROM members m
JOIN stores s ON s.id = m.store_id
LEFT JOIN balances b ON b.member_id = m.id AND b.deleted_at IS NULL
WHERE m.deleted_at IS NULL AND m.birthday IS NOT NULL AND m.consume_count >= ?2
GROUP BY m.id
HAVING daysTo <= ?1
ORDER BY daysTo ASC, balanceCents DESC
LIMIT 500
`;

const MEMBER_PROFILE_SQL = `
SELECT m.id, m.full_name AS name, m.phone_e164 AS mobile, s.name AS store, m.gender,
       m.birthday, m.joined_at AS joinedAt, m.last_visit_at AS lastVisit,
       m.consume_count AS consumeCount, m.status,
       SUM(COALESCE(b.paid_balance, 0) + COALESCE(b.gift_balance, 0)) AS balanceCents,
       SUM(COALESCE(b.points_balance, 0)) AS pointsBalance,
       SUM(COALESCE(b.debt_balance, 0)) AS debtBalanceCents
FROM members m
JOIN stores s ON s.id = m.store_id
LEFT JOIN balances b ON b.member_id = m.id AND b.deleted_at IS NULL
WHERE m.deleted_at IS NULL AND m.id = ?1
GROUP BY m.id
`;

const MEMBER_ORDERS_SQL = `
SELECT t.id, t.transaction_no AS orderSn, t."TEXT" AS type, t.net_amount AS amountCents,
       s.name AS store, e.full_name AS employee, t.transaction_at AS createTime, t.status
FROM transactions t
JOIN stores s ON s.id = t.store_id
LEFT JOIN employees e ON e.id = t.cashier_employee_id
WHERE t.deleted_at IS NULL AND t.member_id = ?1
ORDER BY t.transaction_at DESC
LIMIT 50
`;

const MEMBER_BALANCE_TIMELINE_SQL = `
SELECT t.transaction_at AS ts, t.transaction_no AS orderSn, t."TEXT" AS type,
       t.net_amount AS amountCents, t.paid_balance_used AS paidBalanceUsedCents,
       t.gift_balance_used AS giftBalanceUsedCents
FROM transactions t
WHERE t.deleted_at IS NULL AND t.member_id = ?1
ORDER BY t.transaction_at ASC
LIMIT 500
`;

const ORDERS_SQL = `
SELECT t.id, t.transaction_no AS orderSn, t."TEXT" AS type, t.net_amount AS amountCents,
       t.gross_amount AS grossAmountCents, t.discount_amount AS discountAmountCents,
       s.name AS store, m.full_name AS member, e.full_name AS employee,
       t.transaction_at AS createTime, t.status
FROM transactions t
JOIN stores s ON s.id = t.store_id
LEFT JOIN members m ON m.id = t.member_id
LEFT JOIN employees e ON e.id = t.cashier_employee_id
WHERE t.deleted_at IS NULL
  AND (?1 IS NULL OR t."TEXT" = ?1)
  AND (?2 IS NULL OR s.name = ?2)
  AND (?3 IS NULL OR t.transaction_at >= ?3)
  AND (?4 IS NULL OR t.transaction_at <= ?4)
ORDER BY t.transaction_at DESC
LIMIT ?5 OFFSET ?6
`;

const MIDNIGHT_REFUNDS_SQL = `
SELECT t.transaction_no AS orderSn, t."TEXT" AS type, t.net_amount AS amountCents,
       s.name AS store, e.full_name AS employee, t.transaction_at AS createTime
FROM transactions t
JOIN stores s ON s.id = t.store_id
LEFT JOIN employees e ON e.id = t.cashier_employee_id
WHERE t.deleted_at IS NULL
  AND t."TEXT" IN ('card_refund', 'package_refund', 'sales_return')
  AND t.net_amount >= ?1
  AND CAST(strftime('%H', t.transaction_at) AS INTEGER) BETWEEN 0 AND 5
ORDER BY t.transaction_at DESC
LIMIT 500
`;

const BALANCE_MISMATCH_SQL = `
WITH claimed AS (
  SELECT m.id, m.full_name AS name, m.phone_e164 AS mobile, s.name AS store,
         SUM(COALESCE(b.paid_balance, 0) + COALESCE(b.gift_balance, 0)) AS claimedCents
  FROM members m
  JOIN stores s ON s.id = m.store_id
  LEFT JOIN balances b ON b.member_id = m.id AND b.deleted_at IS NULL
  WHERE m.deleted_at IS NULL
  GROUP BY m.id
),
realized AS (
  SELECT member_id,
         SUM(CASE WHEN "TEXT" IN ('topup', 'open_card') THEN net_amount ELSE 0 END)
       - SUM(CASE WHEN "TEXT" IN ('consume', 'card_refund', 'package_refund', 'sales_return') THEN net_amount ELSE 0 END) AS realCents
  FROM transactions
  WHERE deleted_at IS NULL AND member_id IS NOT NULL
  GROUP BY member_id
)
SELECT c.name, c.mobile, c.store, c.claimedCents, COALESCE(r.realCents, 0) AS realCents,
       ABS(c.claimedCents - COALESCE(r.realCents, 0)) AS diffCents
FROM claimed c
LEFT JOIN realized r ON r.member_id = c.id
WHERE ABS(c.claimedCents - COALESCE(r.realCents, 0)) >= ?1
ORDER BY diffCents DESC
LIMIT 500
`;

const COUNT_MISMATCH_SQL = `
WITH real_counts AS (
  SELECT member_id, COUNT(*) AS realCount
  FROM transactions
  WHERE deleted_at IS NULL AND member_id IS NOT NULL AND "TEXT" = 'consume'
  GROUP BY member_id
)
SELECT m.full_name AS name, m.phone_e164 AS mobile, s.name AS store,
       m.consume_count AS claimed, COALESCE(r.realCount, 0) AS real,
       ABS(m.consume_count - COALESCE(r.realCount, 0)) AS diff
FROM members m
JOIN stores s ON s.id = m.store_id
LEFT JOIN real_counts r ON r.member_id = m.id
WHERE m.deleted_at IS NULL AND ABS(m.consume_count - COALESCE(r.realCount, 0)) >= ?1
ORDER BY diff DESC
LIMIT 500
`;

export async function getHealth(env: Env) {
  const row = await env.DB.prepare(HEALTH_SQL).first<{ count: number }>();
  return { status: "ok", dbRowCount: row?.count ?? 0, ts: new Date().toISOString() };
}

export async function getOverview(env: Env): Promise<Overview> {
  const [counts, monthly, payments, rfm] = await Promise.all([
    env.DB.prepare(OVERVIEW_COUNTS_SQL).first<Record<string, number>>(),
    env.DB.prepare(MONTHLY_ORDER_COUNTS_SQL).all<{ month: string; count: number }>(),
    env.DB.prepare(PAYMENT_VARIANTS_SQL).all<{ name: string; count: number }>(),
    env.DB.prepare(RFM_BUCKETS_SQL).all<{ bucket: string; count: number }>()
  ]);
  const c = counts ?? {};
  return {
    generatedAt: new Date().toISOString(),
    totalMembers: num(c.totalMembers),
    totalOrders: num(c.totalOrders),
    totalBalance: dollars(c.totalBalanceCents),
    totalCharge: dollars(c.totalChargeCents),
    active30: num(c.active30),
    active365: num(c.active365),
    dormantCount: num(c.dormantCount),
    storeCount: num(c.storeCount),
    employeeCount: num(c.employeeCount),
    withSalaryCount: num(c.withSalaryCount),
    topVIPCount: num(c.topVIPCount),
    atRiskCount: num(c.atRiskCount),
    bdVIPCount: num(c.bdVIPCount),
    monthlyOrderCounts: monthly.results.map((r) => [r.month, num(r.count)]),
    rfmBuckets: Object.fromEntries(rfm.results.map((r) => [r.bucket, num(r.count)])),
    paymentVariants: payments.results.map((r) => [r.name, num(r.count)])
  };
}

export async function getStores(env: Env): Promise<StoreSummary[]> {
  const rows = await env.DB.prepare(STORES_SQL).all<Record<string, unknown>>();
  return rows.results.map(mapStore);
}

export async function getEmployees(env: Env, store: string | null, filter: string | null, limit: number): Promise<EmployeeSummary[]> {
  const rows = await env.DB.prepare(EMPLOYEES_BASE_SQL).bind(store, filter, limit).all<Record<string, unknown>>();
  return rows.results.map(mapEmployee);
}

export async function getTopMembers(env: Env, n: number) {
  const rows = await env.DB.prepare(TOP_MEMBERS_SQL).bind(n).all<Record<string, unknown>>();
  return rows.results.map((r) => ({
    id: text(r.id),
    name: text(r.name),
    mobile: nullableText(r.mobile),
    store: text(r.store),
    balance: dollars(r.balanceCents),
    consumeCount: num(r.consumeCount),
    lastVisit: nullableText(r.lastVisit)
  }));
}

export async function getAtRiskMembers(env: Env, minBalanceDollars: number, minDays: number) {
  const rows = await env.DB.prepare(AT_RISK_SQL).bind(Math.round(minBalanceDollars * 100), minDays).all<Record<string, unknown>>();
  return rows.results.map((r) => ({
    id: text(r.id),
    name: text(r.name),
    mobile: nullableText(r.mobile),
    store: text(r.store),
    balance: dollars(r.balanceCents),
    daysAway: num(r.daysAway)
  }));
}

export async function getBirthdayMembers(env: Env, days: number, minCount: number) {
  const rows = await env.DB.prepare(BIRTHDAY_SQL).bind(days, minCount).all<Record<string, unknown>>();
  return rows.results.map((r) => ({
    id: text(r.id),
    name: text(r.name),
    mobile: nullableText(r.mobile),
    store: text(r.store),
    daysTo: num(r.daysTo),
    consumeCount: num(r.consumeCount),
    balance: dollars(r.balanceCents)
  }));
}

export async function getMember(env: Env, id: string) {
  const [profile, orders, timeline] = await Promise.all([
    env.DB.prepare(MEMBER_PROFILE_SQL).bind(id).first<Record<string, unknown>>(),
    env.DB.prepare(MEMBER_ORDERS_SQL).bind(id).all<Record<string, unknown>>(),
    env.DB.prepare(MEMBER_BALANCE_TIMELINE_SQL).bind(id).all<Record<string, unknown>>()
  ]);
  if (!profile) return null;
  return {
    profile: {
      id: text(profile.id),
      name: text(profile.name),
      mobile: nullableText(profile.mobile),
      store: text(profile.store),
      gender: text(profile.gender),
      birthday: nullableText(profile.birthday),
      joinedAt: nullableText(profile.joinedAt),
      lastVisit: nullableText(profile.lastVisit),
      consumeCount: num(profile.consumeCount),
      status: text(profile.status),
      balance: dollars(profile.balanceCents),
      pointsBalance: num(profile.pointsBalance),
      debtBalance: dollars(profile.debtBalanceCents)
    },
    orders: orders.results.map(mapOrder),
    balanceTimeline: timeline.results.map((r) => ({
      ts: text(r.ts),
      orderSn: text(r.orderSn),
      type: text(r.type),
      amount: dollars(r.amountCents),
      paidBalanceUsed: dollars(r.paidBalanceUsedCents),
      giftBalanceUsed: dollars(r.giftBalanceUsedCents)
    }))
  };
}

export async function getOrders(
  env: Env,
  type: string | null,
  store: string | null,
  from: string | null,
  to: string | null,
  limit: number,
  offset: number
) {
  const rows = await env.DB.prepare(ORDERS_SQL).bind(type, store, from, to, limit, offset).all<Record<string, unknown>>();
  return rows.results.map(mapOrder);
}

export async function getMidnightRefunds(env: Env, thresholdDollars: number) {
  const rows = await env.DB.prepare(MIDNIGHT_REFUNDS_SQL).bind(Math.round(thresholdDollars * 100)).all<Record<string, unknown>>();
  return rows.results.map((r) => ({
    orderSn: text(r.orderSn),
    type: text(r.type),
    amount: dollars(r.amountCents),
    store: text(r.store),
    employee: nullableText(r.employee),
    createTime: text(r.createTime)
  }));
}

export async function getBalanceMismatch(env: Env, minDiffDollars: number) {
  const rows = await env.DB.prepare(BALANCE_MISMATCH_SQL).bind(Math.round(minDiffDollars * 100)).all<Record<string, unknown>>();
  return rows.results.map((r) => ({
    name: text(r.name),
    mobile: nullableText(r.mobile),
    store: text(r.store),
    claimed: dollars(r.claimedCents),
    real: dollars(r.realCents),
    diff: dollars(r.diffCents)
  }));
}

export async function getCountMismatch(env: Env, minDiff: number) {
  const rows = await env.DB.prepare(COUNT_MISMATCH_SQL).bind(minDiff).all<Record<string, unknown>>();
  return rows.results.map((r) => ({
    name: text(r.name),
    mobile: nullableText(r.mobile),
    store: text(r.store),
    claimed: num(r.claimed),
    real: num(r.real),
    diff: num(r.diff)
  }));
}

export async function getPaymentVariants(env: Env) {
  const rows = await env.DB.prepare(PAYMENT_VARIANTS_SQL).all<{ name: string; count: number }>();
  return rows.results.map((r) => [r.name, num(r.count)] as [string, number]);
}

function mapStore(r: Record<string, unknown>): StoreSummary {
  return {
    name: text(r.name),
    orders: num(r.orders),
    consumeRevenue: dollars(r.consumeRevenueCents),
    topupRevenue: dollars(r.topupRevenueCents),
    packageSale: dollars(r.packageSaleCents),
    openCard: dollars(r.openCardCents),
    refunds: dollars(r.refundsCents),
    grossRevenue: dollars(r.grossRevenueCents),
    memberCount: num(r.memberCount),
    memberBalance: dollars(r.memberBalanceCents),
    dormantBalance: dollars(r.dormantBalanceCents),
    dormantPct: num(r.dormantPct),
    maxDay: num(r.maxDay),
    activeDays: num(r.activeDays),
    topPayment: nullableText(r.topPayment)
  };
}

function mapEmployee(r: Record<string, unknown>): EmployeeSummary {
  const monthlyTotalCost = nullableDollars(r.monthlyTotalCostCents);
  const serviceRevenue = dollars(r.serviceRevenueCents);
  return {
    name: text(r.name),
    stores: text(r.storesCsv).split(",").filter(Boolean),
    serviceOrders: num(r.serviceOrders),
    serviceRevenue,
    createOrders: num(r.createOrders),
    createAmount: dollars(r.createAmountCents),
    refundTouches: num(r.refundTouches),
    monthlyBase: nullableDollars(r.monthlyBaseCents),
    monthlyTotalCost,
    estTotalCost3y: nullableDollars(r.estTotalCost3yCents),
    profit3y: nullableDollars(r.profit3yCents),
    hasSalary: Boolean(num(r.hasSalary))
  };
}

function mapOrder(r: Record<string, unknown>) {
  return {
    id: text(r.id),
    orderSn: text(r.orderSn),
    type: text(r.type),
    amount: dollars(r.amountCents),
    grossAmount: nullableDollars(r.grossAmountCents),
    discountAmount: nullableDollars(r.discountAmountCents),
    store: text(r.store),
    member: nullableText(r.member),
    employee: nullableText(r.employee),
    createTime: text(r.createTime),
    status: nullableText(r.status)
  };
}

function dollars(value: unknown): number {
  return Math.round(num(value)) / 100;
}

function nullableDollars(value: unknown): number | null {
  return value === null || value === undefined ? null : dollars(value);
}

function num(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "string") return Number(value);
  return 0;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : String(value ?? "");
}

function nullableText(value: unknown): string | null {
  return value === null || value === undefined ? null : text(value);
}
