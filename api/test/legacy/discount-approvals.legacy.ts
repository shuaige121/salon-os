/**
 * P5-B2 · `/api/discount-approvals` unit test.
 *
 * Mirrors orders.test.ts / members.test.ts: a minimal better-sqlite3 D1
 * surrogate seeded with the live schema, then direct calls to the exported
 * pure functions in `routes/discount-approvals.ts`.
 *
 * Coverage (7 tests — matches P5-B2 contract + routing safety):
 *   1. routeByPct routing table — 5% → manager, 15% → manager, 20% →
 *      finance, 35% → boss (boundary cases).
 *   2. validateRequest rejects malformed inputs (pct > 100, discount >
 *      gross, reason too short).
 *   3. createApproval persists a pending row with correct routed_to_role
 *      recomputed server-side (NOT trusted from the client).
 *   4. listApprovals scopes by role:
 *        boss    → every row
 *        finance → finance + boss rows
 *        manager → only manager rows in own store
 *   5. listApprovals `mine` filter returns only rows the caller submitted
 *      regardless of role.
 *   6. decideApproval transitions pending → approved, records approver_id
 *      + approved_at, and refuses a second decision (NOT_PENDING).
 *   7. decideApproval refuses a role mismatch (manager on finance-tier
 *      request) but allows boss over-approval.
 */

import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  routeByPct,
  validateRequest,
  createApproval,
  listApprovals,
  decideApproval,
  makeApprovalId
} from "../../src/routes/discount-approvals";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeDB(Database: any) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sqlite = new Database(":memory:") as any;
  const schema = readFileSync(
    resolve(__dirname, "../../db/schema.sql"),
    "utf8"
  );
  sqlite.exec(schema);

  // FK parents: entity + stores + users (cashier, manager, finance, boss).
  sqlite.exec(`
    INSERT OR IGNORE INTO org_entities (id, uen, legal_name, entity_type)
      VALUES ('ent-dh', 'UEN-TEST', 'Dan Hana Group Pte Ltd', 'pte_ltd');
    INSERT OR IGNORE INTO org_stores (id, legacy_id, entity_id, display_name, service_category)
      VALUES ('store-1', 'store-1', 'ent-dh', 'Store 1', 'hair');
    INSERT OR IGNORE INTO org_stores (id, legacy_id, entity_id, display_name, service_category)
      VALUES ('store-2', 'store-2', 'ent-dh', 'Store 2', 'hair');
    INSERT OR IGNORE INTO sys_users (id, login_name) VALUES ('u-staff-1', 'staff_alice');
    INSERT OR IGNORE INTO sys_users (id, login_name) VALUES ('u-staff-2', 'staff_bob');
    INSERT OR IGNORE INTO sys_users (id, login_name) VALUES ('u-mgr-1',   'manager_mei');
    INSERT OR IGNORE INTO sys_users (id, login_name) VALUES ('u-fin-1',   'finance_fay');
    INSERT OR IGNORE INTO sys_users (id, login_name) VALUES ('u-boss-1',  'boss_ben');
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

describe("P5-B2 · /api/discount-approvals", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let Database: any;

  beforeAll(async () => {
    try {
      Database = (await import("better-sqlite3")).default;
      const probe = new Database(":memory:");
      probe.close();
    } catch (e) {
      console.warn(
        `[discount-approvals.test] better-sqlite3 unavailable (${(e as Error).message}) — skipping.`
      );
      Database = null;
    }
  });

  it("routeByPct — boundary thresholds map to correct role", () => {
    expect(routeByPct(5)).toBe("manager");
    expect(routeByPct(10)).toBe("manager"); // ≥10 → manager
    expect(routeByPct(15)).toBe("manager");
    expect(routeByPct(20)).toBe("finance"); // ≥20 → finance
    expect(routeByPct(25)).toBe("finance");
    expect(routeByPct(30)).toBe("boss");    // ≥30 → boss
    expect(routeByPct(35)).toBe("boss");
    expect(routeByPct(99)).toBe("boss");
  });

  it("validateRequest rejects malformed inputs", () => {
    // pct > 100
    expect(
      validateRequest({
        mode: "pct",
        value: 150,
        discount_cents: 1000,
        gross_cents: 10_000,
        reason: "member birthday",
        store_id: "store-1"
      }).ok
    ).toBe(false);

    // discount > gross
    expect(
      validateRequest({
        mode: "cents",
        value: 20_000,
        discount_cents: 20_000,
        gross_cents: 10_000,
        reason: "member birthday",
        store_id: "store-1"
      }).error
    ).toBe("DISCOUNT_EXCEEDS_GROSS");

    // reason too short
    expect(
      validateRequest({
        mode: "pct",
        value: 10,
        discount_cents: 1_000,
        gross_cents: 10_000,
        reason: "x",
        store_id: "store-1"
      }).error
    ).toBe("REASON_TOO_SHORT");

    // store_id missing
    expect(
      validateRequest({
        mode: "pct",
        value: 10,
        discount_cents: 1_000,
        gross_cents: 10_000,
        reason: "member birthday"
      }).error
    ).toBe("STORE_REQUIRED");

    // happy path
    expect(
      validateRequest({
        mode: "pct",
        value: 15,
        discount_cents: 1_500,
        gross_cents: 10_000,
        reason: "member birthday",
        store_id: "store-1"
      }).ok
    ).toBe(true);
  });

  it("createApproval persists pending row + recomputes routing server-side", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    // Staff submits a 25% discount → routes to finance.
    const r = await createApproval(db as unknown as D1Database, {
      requesterId: "u-staff-1",
      input: {
        mode: "pct",
        value: 25,
        discount_cents: 2_500,
        gross_cents: 10_000,
        reason: "VIP customer goodwill gesture",
        store_id: "store-1"
      }
    });
    expect(r.id).toMatch(/^da_[0-9a-f]{32}$/);
    expect(r.routed_to_role).toBe("finance");
    expect(r.pct).toBe(25);

    // Row is persisted + queryable.
    const listed = await listApprovals(db as unknown as D1Database, {
      callerRole: "boss",
      callerStoreId: null,
      callerUserId: null
    });
    expect(listed.total).toBe(1);
    const row = listed.items[0]!;
    expect(row.status).toBe("pending");
    expect(row.routed_to_role).toBe("finance");
    expect(row.pct).toBe(25);
    expect(row.discount_cents).toBe("2500");
    expect(row.requested_by).toBe("u-staff-1");
    expect(row.requester_name).toBe("staff_alice");
    expect(row.store_id).toBe("store-1");
    expect(row.reason).toBe("VIP customer goodwill gesture");

    // Cents-mode request also recomputes route: gross=1000, discount=500 →
    // effective pct 50% → boss tier.  Stored pct = null (client used cents).
    const r2 = await createApproval(db as unknown as D1Database, {
      requesterId: "u-staff-2",
      input: {
        mode: "cents",
        value: 500,
        discount_cents: 500,
        gross_cents: 1_000,
        reason: "Service delay compensation",
        store_id: "store-1"
      }
    });
    expect(r2.routed_to_role).toBe("boss");
    expect(r2.pct).toBeNull();
  });

  it("listApprovals scopes by role", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    // Seed 4 rows across stores + routed roles.
    const mk = (
      store: string,
      requester: string,
      routed: string,
      pct: number
    ) => {
      const id = makeApprovalId();
      db._sqlite.prepare(
        `INSERT INTO txn_discount_approvals
           (approval_id, store_id, requested_by, status, routed_to_role, pct, discount_cents, reason)
         VALUES (?, ?, ?, 'pending', ?, ?, 1000, 'reason long enough')`
      ).run(id, store, requester, routed, pct);
      return id;
    };
    mk("store-1", "u-staff-1", "manager", 12); // S1 manager-tier
    mk("store-2", "u-staff-2", "manager", 11); // S2 manager-tier
    mk("store-1", "u-staff-1", "finance", 22); // S1 finance-tier
    mk("store-1", "u-staff-1", "boss",    35); // S1 boss-tier

    // Boss sees everything (4).
    const bossView = await listApprovals(db as unknown as D1Database, {
      callerRole: "boss",
      callerStoreId: null,
      callerUserId: "u-boss-1"
    });
    expect(bossView.total).toBe(4);

    // Finance sees finance + boss (2).
    const financeView = await listApprovals(db as unknown as D1Database, {
      callerRole: "finance",
      callerStoreId: null,
      callerUserId: "u-fin-1"
    });
    expect(financeView.total).toBe(2);
    expect(
      financeView.items.every(
        (r) => r.routed_to_role === "finance" || r.routed_to_role === "boss"
      )
    ).toBe(true);

    // Manager in store-1 sees only manager-tier in store-1 (1).
    const managerView = await listApprovals(db as unknown as D1Database, {
      callerRole: "manager",
      callerStoreId: "store-1",
      callerUserId: "u-mgr-1"
    });
    expect(managerView.total).toBe(1);
    expect(managerView.items[0]!.store_id).toBe("store-1");
    expect(managerView.items[0]!.routed_to_role).toBe("manager");

    // Manager in store-2 sees the store-2 manager-tier row (1).
    const managerStore2 = await listApprovals(db as unknown as D1Database, {
      callerRole: "manager",
      callerStoreId: "store-2",
      callerUserId: "u-mgr-1"
    });
    expect(managerStore2.total).toBe(1);
    expect(managerStore2.items[0]!.store_id).toBe("store-2");
  });

  it("listApprovals `mine=true` returns only caller's own requests", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    // Two staff, three rows; alice raised 2, bob raised 1.
    await createApproval(db as unknown as D1Database, {
      requesterId: "u-staff-1",
      input: {
        mode: "pct",
        value: 12,
        discount_cents: 1_200,
        gross_cents: 10_000,
        reason: "alice request one",
        store_id: "store-1"
      }
    });
    await createApproval(db as unknown as D1Database, {
      requesterId: "u-staff-1",
      input: {
        mode: "pct",
        value: 22,
        discount_cents: 2_200,
        gross_cents: 10_000,
        reason: "alice request two",
        store_id: "store-1"
      }
    });
    await createApproval(db as unknown as D1Database, {
      requesterId: "u-staff-2",
      input: {
        mode: "pct",
        value: 15,
        discount_cents: 1_500,
        gross_cents: 10_000,
        reason: "bob request solo",
        store_id: "store-1"
      }
    });

    // Alice's `mine` view → 2 rows.
    const aliceMine = await listApprovals(db as unknown as D1Database, {
      callerRole: "staff",
      callerStoreId: "store-1",
      callerUserId: "u-staff-1",
      mine: true
    });
    expect(aliceMine.total).toBe(2);
    expect(
      aliceMine.items.every((r) => r.requested_by === "u-staff-1")
    ).toBe(true);

    // Bob's `mine` view → 1 row.
    const bobMine = await listApprovals(db as unknown as D1Database, {
      callerRole: "staff",
      callerStoreId: "store-1",
      callerUserId: "u-staff-2",
      mine: true
    });
    expect(bobMine.total).toBe(1);
    expect(bobMine.items[0]!.requester_name).toBe("staff_bob");
  });

  it("decideApproval pending→approved + guards second decision", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    const { id } = await createApproval(db as unknown as D1Database, {
      requesterId: "u-staff-1",
      input: {
        mode: "pct",
        value: 12,
        discount_cents: 1_200,
        gross_cents: 10_000,
        reason: "member birthday gift",
        store_id: "store-1"
      }
    });

    const ok = await decideApproval(db as unknown as D1Database, {
      approvalId: id,
      decision: "approved",
      approverId: "u-mgr-1",
      approverRole: "manager"
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.row.status).toBe("approved");
      expect(ok.row.approver_id).toBe("u-mgr-1");
      expect(ok.row.approver_name).toBe("manager_mei");
      expect(ok.row.decided_at).toBeTruthy();
    }

    // A second decision on the same id must fail with NOT_PENDING.
    const retry = await decideApproval(db as unknown as D1Database, {
      approvalId: id,
      decision: "rejected",
      approverId: "u-mgr-1",
      approverRole: "manager",
      rejectionNote: "change of mind"
    });
    expect(retry.ok).toBe(false);
    if (!retry.ok) {
      expect(retry.code).toBe("NOT_PENDING");
    }

    // Unknown id → NOT_FOUND.
    const missing = await decideApproval(db as unknown as D1Database, {
      approvalId: "da_doesnotexist",
      decision: "approved",
      approverId: "u-mgr-1",
      approverRole: "manager"
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.code).toBe("NOT_FOUND");
  });

  it("decideApproval rejects role-mismatch but accepts boss over-approval", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    // 25% discount → finance-tier.
    const { id: financeReq } = await createApproval(db as unknown as D1Database, {
      requesterId: "u-staff-1",
      input: {
        mode: "pct",
        value: 25,
        discount_cents: 2_500,
        gross_cents: 10_000,
        reason: "VIP member finance tier",
        store_id: "store-1"
      }
    });

    // Manager attempts finance-tier approval → 403 ROLE_MISMATCH.
    const managerAttempt = await decideApproval(db as unknown as D1Database, {
      approvalId: financeReq,
      decision: "approved",
      approverId: "u-mgr-1",
      approverRole: "manager"
    });
    expect(managerAttempt.ok).toBe(false);
    if (!managerAttempt.ok) expect(managerAttempt.code).toBe("ROLE_MISMATCH");

    // Row still pending.
    const stillPending = await listApprovals(db as unknown as D1Database, {
      callerRole: "boss",
      callerStoreId: null,
      callerUserId: null
    });
    expect(stillPending.items.find((x) => x.id === financeReq)!.status).toBe(
      "pending"
    );

    // Finance approves → OK.
    const financeOk = await decideApproval(db as unknown as D1Database, {
      approvalId: financeReq,
      decision: "approved",
      approverId: "u-fin-1",
      approverRole: "finance"
    });
    expect(financeOk.ok).toBe(true);

    // For a SEPARATE boss-tier request, boss over-approves it directly.
    const { id: bossReq } = await createApproval(db as unknown as D1Database, {
      requesterId: "u-staff-2",
      input: {
        mode: "pct",
        value: 35,
        discount_cents: 3_500,
        gross_cents: 10_000,
        reason: "major holiday promotion",
        store_id: "store-1"
      }
    });
    const bossDecision = await decideApproval(db as unknown as D1Database, {
      approvalId: bossReq,
      decision: "approved",
      approverId: "u-boss-1",
      approverRole: "boss"
    });
    expect(bossDecision.ok).toBe(true);
    if (bossDecision.ok) {
      expect(bossDecision.row.routed_to_role).toBe("boss");
      expect(bossDecision.row.approver_id).toBe("u-boss-1");
    }

    // Boss also over-approves a manager-tier request (escalation inversion ok).
    const { id: mgrReq } = await createApproval(db as unknown as D1Database, {
      requesterId: "u-staff-1",
      input: {
        mode: "pct",
        value: 12,
        discount_cents: 1_200,
        gross_cents: 10_000,
        reason: "routine birthday discount",
        store_id: "store-1"
      }
    });
    const bossOverride = await decideApproval(db as unknown as D1Database, {
      approvalId: mgrReq,
      decision: "approved",
      approverId: "u-boss-1",
      approverRole: "boss"
    });
    expect(bossOverride.ok).toBe(true);
  });

  it("decideApproval reject path records rejection_note + decided_at", async () => {
    if (!Database) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = makeDB(Database);

    const { id } = await createApproval(db as unknown as D1Database, {
      requesterId: "u-staff-1",
      input: {
        mode: "pct",
        value: 12,
        discount_cents: 1_200,
        gross_cents: 10_000,
        reason: "refund request, alternative path",
        store_id: "store-1"
      }
    });

    const rejected = await decideApproval(db as unknown as D1Database, {
      approvalId: id,
      decision: "rejected",
      approverId: "u-mgr-1",
      approverRole: "manager",
      rejectionNote: "Please file a proper refund through the refund flow"
    });
    expect(rejected.ok).toBe(true);
    if (rejected.ok) {
      expect(rejected.row.status).toBe("rejected");
      expect(rejected.row.rejection_note).toBe(
        "Please file a proper refund through the refund flow"
      );
      expect(rejected.row.approver_id).toBe("u-mgr-1");
      expect(rejected.row.decided_at).toBeTruthy();
    }
  });
});
