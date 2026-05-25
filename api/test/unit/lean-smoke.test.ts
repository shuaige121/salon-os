import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import app from "../../src/index";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let Database: any;

beforeAll(async () => {
  try {
    Database = (await import("better-sqlite3")).default;
  } catch (e) {
    console.warn(
      `[lean-smoke.test] better-sqlite3 unavailable (${(e as Error).message}) — skipping.`
    );
  }
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeDB(): any {
  if (!Database) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sqlite = new Database(":memory:") as any;
  sqlite.exec(readFileSync(resolve(__dirname, "../../db/schema.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(__dirname, "../../db/seed.lean.sql"), "utf8"));
  sqlite.pragma("foreign_keys = ON");
  return {
    _sqlite: sqlite,
    prepare(sql: string) {
      return {
        bind(...args: unknown[]) {
          return {
            async first<T = unknown>() {
              return (sqlite.prepare(sql).get(...args) ?? null) as T | null;
            },
            async run() {
              return { success: true, meta: sqlite.prepare(sql).run(...args) };
            },
            async all<T = unknown>() {
              return { results: sqlite.prepare(sql).all(...args) as T[] };
            }
          };
        },
        async first<T = unknown>() {
          return (sqlite.prepare(sql).get() ?? null) as T | null;
        },
        async run() {
          return { success: true, meta: sqlite.prepare(sql).run() };
        },
        async all<T = unknown>() {
          return { results: sqlite.prepare(sql).all() as T[] };
        }
      };
    },
    async exec(sql: string) {
      sqlite.exec(sql);
      return { count: 0, duration: 0 };
    }
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeEnv(db: any) {
  return {
    APP_ENV: "test",
    PUBLIC_BASE_URL: "http://localhost",
    JWT_SECRET: "test-secret",
    DB: db,
    TOKENS: {},
    CACHE: {},
    IMPORTS: {},
    DOCS: {},
    RECEIPTS: {}
  };
}

function ownerHeaders(cookie: string) {
  return {
    "content-type": "application/json",
    cookie
  };
}

describe("Lean OS API smoke", () => {
  it("loads schema, logs in, and runs core customer/appointment/order/report flow", async () => {
    const db = makeDB();
    if (!db) return;
    const env = makeEnv(db);

    const health = await app.request("/health", undefined, env);
    expect(health.status).toBe(200);
    expect((await health.json()).schema).toBe("lean-os");

    const login = await app.request(
      "/api/auth/login",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ login_name: "owner", password: "000000" })
      },
      env
    );
    expect(login.status).toBe(200);
    const loginBody = (await login.json()) as { ok: boolean; role: string; lean_role: string };
    expect(loginBody.ok).toBe(true);
    expect(loginBody.role).toBe("boss");
    expect(loginBody.lean_role).toBe("owner");
    const cookie = login.headers.get("set-cookie")?.split(";")[0] ?? "";
    expect(cookie).toMatch(/^salon_os_session=/);

    const customer = await app.request(
      "/api/customers",
      {
        method: "POST",
        headers: ownerHeaders(cookie),
        body: JSON.stringify({
          display_name: "Alice Tan",
          phone_e164: "+6590000000",
          home_store_id: "store_hq"
        })
      },
      env
    );
    expect(customer.status).toBe(201);
    const customerBody = (await customer.json()) as { customer: { id: string } };
    expect(customerBody.customer.id).toMatch(/^cust_/);

    const appointment = await app.request(
      "/api/appointments",
      {
        method: "POST",
        headers: ownerHeaders(cookie),
        body: JSON.stringify({
          store_id: "store_hq",
          customer_id: customerBody.customer.id,
          start_at: "2026-05-01T02:00:00.000Z",
          services: [
            {
              service_name_snapshot: "Hair cut",
              duration_minutes: 60,
              price_cents: 3000
            }
          ]
        })
      },
      env
    );
    expect(appointment.status).toBe(201);
    const appointmentBody = (await appointment.json()) as { appointment: { id: string } };
    expect(appointmentBody.appointment.id).toMatch(/^appt_/);

    const order = await app.request(
      "/api/orders",
      {
        method: "POST",
        headers: ownerHeaders(cookie),
        body: JSON.stringify({
          store_id: "store_hq",
          customer_id: customerBody.customer.id,
          appointment_id: appointmentBody.appointment.id,
          business_date: "2026-05-01",
          items: [
            {
              item_type: "service",
              description_snapshot: "Hair cut",
              quantity: 1,
              unit_price_cents: 3000,
              discount_cents: 0,
              gst_mode: "inclusive",
              commission_eligible: true
            }
          ]
        })
      },
      env
    );
    expect(order.status).toBe(201);
    const orderBody = (await order.json()) as { order: { id: string; total_cents: number } };
    expect(orderBody.order.total_cents).toBe(3000);

    const payment = await app.request(
      `/api/orders/${orderBody.order.id}/payments`,
      {
        method: "POST",
        headers: ownerHeaders(cookie),
        body: JSON.stringify({
          payment_method_id: "pay_cash",
          amount_cents: 3000
        })
      },
      env
    );
    expect(payment.status).toBe(200);

    const close = await app.request(
      `/api/orders/${orderBody.order.id}/close`,
      { method: "POST", headers: ownerHeaders(cookie) },
      env
    );
    expect(close.status).toBe(200);
    const closeBody = (await close.json()) as { order: { status: string; balance_due_cents: number } };
    expect(closeBody.order.status).toBe("closed");
    expect(closeBody.order.balance_due_cents).toBe(0);

    const report = await app.request(
      "/api/reports/revenue?store_id=store_hq",
      { headers: ownerHeaders(cookie) },
      env
    );
    expect(report.status).toBe(200);
    const reportBody = (await report.json()) as { rows: Array<{ total_cents: number }> };
    expect(reportBody.rows[0]?.total_cents).toBe(3000);
  });
});
