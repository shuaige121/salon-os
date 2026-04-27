/**
 * P5-C3 · `/api/orders/:sn` unit test.
 *
 * Mirrors orders.test.ts / refund.test.ts harness (better-sqlite3 `:memory:`
 * D1 surrogate, real schema). Exercises `computeOrderDetail` +
 * `checkOrderDetailScope` directly so every failure mode is provable without
 * a full Hono request.
 *
 * Coverage matrix (7 tests — matches the contract AC):
 *   1. Happy path — boss fetches posted order: full shape, joined customer +
 *      store + cashier + stylist names, line items + payments, `is_refund=0`,
 *      `has_active_refund=false`.
 *   2. Refund linkage (upstream) — original order with a child refund row:
 *      `has_active_refund=true` + `refund_sn` surfaced so the UI can link
 *      through AND suppress the Refund button.
 *   3. Refund linkage (downstream) — on the refund row itself:
 *      `is_refund=1` + `refund_of_order_sn` populated for breadcrumb.
 *   4. NOT_FOUND — unknown SN returns the NOT_FOUND discriminant (handler
 *      maps to 404).
 *   5. Walk-in order (customer_id=NULL) returns `customer_id:null` +
 *      `customer_name:null` without throwing on the LEFT JOIN.
 *   6. Scope — manager from matching store passes; manager from a different
 *      store is rejected with SCOPE_MISMATCH.
 *   7. Scope (boss / finance-aggregate) — boss and finance-with-null-storeId
 *      are always granted regardless of order store.
 */

import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  computeOrderDetail,
  checkOrderDetailScope
} from "../../src/routes/orders";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeDB(Database: any) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sqlite = new Database(":memory:") as any;
  const schema = readFileSync(
    resolve(__dirname, "../../db/schema.sql"),
    "utf8"
  );
  sqlite.exec(schema);

  // FK parents: entity + two stores + one customer + payment methods +
  // employees for cashier/operator/stylist JOINs.
  sqlite.exec(`
    INSERT OR IGNORE INTO org_entities (id, uen, legal_name, entity_type)
      VALUES ('ent-dh', 'UEN-TEST', 'Dan Hana Group Pte Ltd', 'pte_ltd');
    INSERT OR IGNORE INTO org_stores (id, legacy_id, entity_id, display_name, service_category)
      VALUES ('store-1', 'store-1', 'ent-dh', '牛车水店', 'hair');
    INSERT OR IGNORE INTO org_stores (id, legacy_id, entity_id, display_name, service_category)
      VALUES ('store-2', 'store-2', 'ent-dh', '乌节路店', 'hair');
    INSERT OR IGNORE INTO cst_customers (id, full_name, phone_e164, home_store_id, status)
      VALUES ('cst-joe', 'Joe Tan', '+6591234567', 'store-1', 'active');
    INSERT OR IGNORE INTO emp_employees (id, display_name, name_normalized, home_store_id, status)
      VALUES ('emp-cashier', '陈美玲', 'chenmeilin', 'store-1', 'active');
    INSERT OR IGNORE INTO emp_employees (id, display_name, name_normalized, home_store_id, status)
      VALUES ('emp-stylist', 'Priya Nair', 'priyanair', 'store-1', 'active');
    INSERT OR IGNORE INTO fin_payment_methods (id, method_type, display_name, status)
      VALUES ('pm-paynow', 'paynow', 'PayNow', 'active');
  `);

  return {
    _sqlite: sqlite,
    prepare(sql: string) {
      const prep = {
        bind(...args: unknown[]) {
          return {
            _sql: sql,
            _args: args,
            async first<T = unknown>() {
              const row = sqlite.prepare(sql).get(...args);
              return (row ?? null) as T | null;
            },
            async run() {
              const info = sqlite.prepare(sql).run(...args);
              return { success: true, meta: info };
            },
            async all<T = unknown>() {
              const rows = sqlite.prepare(sql).all(...args);
              return { results: rows as T[] };
            }
          };
        },
        async first<T = unknown>() {
          const row = sqlite.prepare(sql).get();
          return (row ?? null) as T | null;
        },
        async run() {
          const info = sqlite.prepare(sql).run();
          return { success: true, meta: info };
        },
        async all<T = unknown>() {
          const rows = sqlite.prepare(sql).all();
          return { results: rows as T[] };
        }
      };
      return prep;
    }
  };
}

/**
 * Seed a canonical posted consume order with 2 line items + 1 payment row
 * so every happy-path assertion has data to land on. Store-1, member-backed.
 * transaction_at UTC 16:00 → SGT business_date '2025-01-02' (proves the
 * generated column flows through the response).
 */
function seedOrder(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  opts: {
    id: string;
    sn: string;
    storeId?: string;
    customerId?: string | null;
    kind?: string;
    status?: string;
    isRefund?: 0 | 1;
    netCents?: number;
    refundOfOrderId?: string | null;
    transactionAt?: string;
  }
) {
  const {
    id,
    sn,
    storeId = "store-1",
    customerId = "cst-joe",
    kind = "consume",
    status = "posted",
    isRefund = 0,
    netCents = 10000,
    refundOfOrderId = null,
    transactionAt = "2025-01-01T16:00:00Z"
  } = opts;
  db._sqlite
    .prepare(
      `INSERT INTO txn_orders
         (id, order_sn, entity_id, store_id, customer_id, cashier_id, operator_id,
          kind, status, transaction_at, gross_cents, discount_cents, net_cents,
          gst_cents, is_refund, refund_of_order_id, source)
       VALUES (?, ?, 'ent-dh', ?, ?, 'emp-cashier', 'emp-cashier', ?, ?, ?,
               ?, 0, ?, 0, ?, ?, 'salon-os')`
    )
    .run(
      id,
      sn,
      storeId,
      customerId,
      kind,
      status,
      transactionAt,
      netCents,
      netCents,
      isRefund,
      refundOfOrderId
    );
}

/** Seed two line items on an order so items[] has length > 1 in assertions. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function seedItems(db: any, orderId: string) {
  const ins = db._sqlite.prepare(
    `INSERT INTO txn_order_items
       (order_id, name_snapshot, kind, quantity, unit_price_cents, discount_cents,
        line_total_cents, assigned_stylist_id, commission_cents)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)`
  );
  ins.run(orderId, "洗剪吹", "service", 1, 4800, 4800, "emp-stylist", 500);
  ins.run(orderId, "染发 (短发)", "service", 1, 5200, 5200, "emp-stylist", 700);
}

/** Seed one payment row — uses PayNow fixture method so the label joins. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function seedPayment(db: any, orderId: string, amountCents = 10000) {
  db._sqlite
    .prepare(
      `INSERT INTO txn_payments (order_id, payment_method_id, amount_cents)
       VALUES (?, ?, ?)`
    )
    .run(orderId, "pm-paynow", amountCents);
}

describe("P5-C3 · /api/orders/:sn · computeOrderDetail + scope", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let Database: any;

  beforeAll(async () => {
    try {
      Database = (await import("better-sqlite3")).default;
      const probe = new Database(":memory:");
      probe.close();
    } catch (e) {
      console.warn(
        `[orders-detail.test] better-sqlite3 unavailable (${(e as Error).message}) — skipping.`
      );
      Database = null;
    }
  });

  it("1. happy path — returns full joined shape with items + payments", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    seedOrder(db, { id: "ord-1", sn: "X202501020001" });
    seedItems(db, "ord-1");
    seedPayment(db, "ord-1");

    const result = await computeOrderDetail(
      db as unknown as D1Database,
      "X202501020001"
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const b = result.body;
    // Header identity + joined display names.
    expect(b.id).toBe("ord-1");
    expect(b.order_sn).toBe("X202501020001");
    expect(b.kind).toBe("consume");
    expect(b.status).toBe("posted");
    expect(b.is_refund).toBe(0);
    expect(b.store_id).toBe("store-1");
    expect(b.store_name).toBe("牛车水店");
    expect(b.customer_id).toBe("cst-joe");
    expect(b.customer_name).toBe("Joe Tan");
    expect(b.cashier_id).toBe("emp-cashier");
    expect(b.cashier_name).toBe("陈美玲");
    expect(b.operator_id).toBe("emp-cashier");
    expect(b.operator_name).toBe("陈美玲");

    // SGT-correct business_date (UTC 16:00 → SGT 2025-01-02 via generated col).
    expect(b.business_date).toBe("2025-01-02");
    expect(b.transaction_at).toBe("2025-01-01T16:00:00Z");

    // Amounts are bigint-as-string on the wire.
    expect(typeof b.net_cents).toBe("string");
    expect(b.net_cents).toBe("10000");
    expect(b.gross_cents).toBe("10000");

    // Items joined + stylist names resolved + ordered by id ASC.
    expect(b.items).toHaveLength(2);
    expect(b.items[0]!.name).toBe("洗剪吹");
    expect(b.items[0]!.unit_price_cents).toBe("4800");
    expect(b.items[0]!.assigned_stylist_id).toBe("emp-stylist");
    expect(b.items[0]!.assigned_stylist_name).toBe("Priya Nair");
    expect(b.items[0]!.commission_cents).toBe("500");
    expect(b.items[1]!.name).toBe("染发 (短发)");
    expect(b.items[1]!.unit_price_cents).toBe("5200");

    // Payments joined + method label resolved.
    expect(b.payments).toHaveLength(1);
    expect(b.payments[0]!.method_id).toBe("pm-paynow");
    expect(b.payments[0]!.method_label).toBe("PayNow");
    expect(b.payments[0]!.amount_cents).toBe("10000");

    // No child refund yet — button remains visible in UI.
    expect(b.has_active_refund).toBe(false);
    expect(b.refund_sn).toBeNull();
    // This row is not a refund itself.
    expect(b.refund_of_order_sn).toBeNull();
    expect(b.refund_of_order_id).toBeNull();
  });

  it("2. refund linkage (upstream) — original surfaces has_active_refund + refund_sn", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    // Original posted → refunded after refund row inserted.
    seedOrder(db, { id: "ord-parent", sn: "X202501020010", status: "refunded" });
    seedItems(db, "ord-parent");
    seedPayment(db, "ord-parent");

    // Child refund row — negative cents, is_refund=1, points back via FK.
    db._sqlite
      .prepare(
        `INSERT INTO txn_orders
           (id, order_sn, entity_id, store_id, customer_id, kind, status,
            transaction_at, gross_cents, discount_cents, net_cents, gst_cents,
            is_refund, refund_of_order_id, source)
         VALUES ('ord-refund', 'REF-20260424023000-ABCDEF', 'ent-dh', 'store-1',
                 'cst-joe', 'refund', 'posted', '2026-04-24T02:30:00.000Z',
                 -10000, 0, -10000, 0, 1, 'ord-parent', 'salon-os')`
      )
      .run();

    const result = await computeOrderDetail(
      db as unknown as D1Database,
      "X202501020010"
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const b = result.body;
    expect(b.order_sn).toBe("X202501020010");
    expect(b.status).toBe("refunded");
    expect(b.is_refund).toBe(0); // THIS row is the original, not the refund.
    expect(b.has_active_refund).toBe(true);
    expect(b.refund_sn).toBe("REF-20260424023000-ABCDEF");
    // Original is not itself a refund of anything.
    expect(b.refund_of_order_sn).toBeNull();
  });

  it("3. refund linkage (downstream) — on the refund row refund_of_order_sn is populated", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    seedOrder(db, { id: "ord-parent", sn: "X202501020020", status: "refunded" });
    // Child refund, query via its own SN.
    db._sqlite
      .prepare(
        `INSERT INTO txn_orders
           (id, order_sn, entity_id, store_id, customer_id, kind, status,
            transaction_at, gross_cents, discount_cents, net_cents, gst_cents,
            is_refund, refund_of_order_id, source)
         VALUES ('ord-child', 'REF-20260424023030-AB12CD', 'ent-dh', 'store-1',
                 'cst-joe', 'refund', 'posted', '2026-04-24T02:30:30.000Z',
                 -10000, 0, -10000, 0, 1, 'ord-parent', 'salon-os')`
      )
      .run();

    const result = await computeOrderDetail(
      db as unknown as D1Database,
      "REF-20260424023030-AB12CD"
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const b = result.body;
    expect(b.is_refund).toBe(1);
    expect(b.kind).toBe("refund");
    expect(b.refund_of_order_id).toBe("ord-parent");
    expect(b.refund_of_order_sn).toBe("X202501020020");
    // A refund row does not itself have a child refund.
    expect(b.has_active_refund).toBe(false);
    expect(b.refund_sn).toBeNull();
  });

  it("4. NOT_FOUND — unknown SN returns the typed error", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    const result = await computeOrderDetail(
      db as unknown as D1Database,
      "X999999990001"
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBe("NOT_FOUND");

    // Also: empty SN is a NOT_FOUND from the query (empty LIKE won't match).
    const empty = await computeOrderDetail(db as unknown as D1Database, "");
    expect(empty.ok).toBe(false);
  });

  it("5. walk-in order — customer_id null flows through without error", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    seedOrder(db, { id: "ord-wi", sn: "X202501030001", customerId: null });
    seedItems(db, "ord-wi");

    const result = await computeOrderDetail(
      db as unknown as D1Database,
      "X202501030001"
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.body.customer_id).toBeNull();
    expect(result.body.customer_name).toBeNull();
    // Items still come back — LEFT JOIN keeps them regardless of customer.
    expect(result.body.items).toHaveLength(2);
  });

  it("6. scope — manager same store passes; manager other store rejected", () => {
    // Pure function: caller identity + order store.
    const sameStore = checkOrderDetailScope(
      { role: "manager", storeId: "store-1" },
      "store-1"
    );
    expect(sameStore).toBeNull();

    const otherStore = checkOrderDetailScope(
      { role: "manager", storeId: "store-2" },
      "store-1"
    );
    expect(otherStore).toBe("SCOPE_MISMATCH");

    // Staff scoped the same way.
    const staffOk = checkOrderDetailScope(
      { role: "staff", storeId: "store-1" },
      "store-1"
    );
    expect(staffOk).toBeNull();

    const staffNo = checkOrderDetailScope(
      { role: "staff", storeId: "store-2" },
      "store-1"
    );
    expect(staffNo).toBe("SCOPE_MISMATCH");

    // Manager with null storeId (shouldn't happen in practice but handle it).
    const mgrNull = checkOrderDetailScope(
      { role: "manager", storeId: null },
      "store-1"
    );
    expect(mgrNull).toBe("SCOPE_MISMATCH");
  });

  it("7. scope — boss and finance-aggregate are always granted", () => {
    // Boss with any / null storeId → global.
    expect(
      checkOrderDetailScope({ role: "boss", storeId: null }, "store-1")
    ).toBeNull();
    expect(
      checkOrderDetailScope({ role: "boss", storeId: "store-9" }, "store-1")
    ).toBeNull();

    // Finance with storeId=null (aggregate view) → global.
    expect(
      checkOrderDetailScope({ role: "finance", storeId: null }, "store-1")
    ).toBeNull();

    // Finance WITH a storeId must match — matches the D4 /reports pattern
    // where finance drills into a single store by omitting storeId and
    // trusting the handler, not by passing a non-matching storeId.
    expect(
      checkOrderDetailScope(
        { role: "finance", storeId: "store-2" },
        "store-1"
      )
    ).toBe("SCOPE_MISMATCH");
  });
});
