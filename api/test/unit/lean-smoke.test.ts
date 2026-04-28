import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import app from "../../src/index";
import { signJwt, type JwtPayload } from "../../src/auth/jwt";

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

const TEST_JWT_SECRET = "test-secret";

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

async function token(overrides: Partial<JwtPayload> = {}) {
  const iat = Math.floor(Date.now() / 1000);
  return await signJwt(
    {
      sub: "usr_owner",
      role: "boss",
      name: "Owner",
      login_name: "owner",
      storeId: "store_hq",
      entityIds: ["ent_main"],
      iat,
      exp: iat + 60 * 60,
      ...overrides
    },
    TEST_JWT_SECRET
  );
}

async function ownerHeaders() {
  const ownerToken = await token();
  return {
    "content-type": "application/json",
    authorization: `Bearer ${ownerToken}`
  };
}

describe("Lean OS API smoke", () => {
  it("blocks first-login temp sessions from business APIs until password change", async () => {
    const db = makeDB();
    if (!db) return;
    const env = makeEnv(db);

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
    const tempCookie = login.headers.get("set-cookie")?.split(";")[0] ?? "";
    expect(tempCookie).toMatch(/^salon_os_session=/);
    expect(await login.json()).toMatchObject({
      ok: true,
      mustChangePassword: true,
      must_change_password: true
    });

    const blocked = await app.request(
      "/api/attendance/qr-ticket",
      {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tempCookie },
        body: JSON.stringify({ store_id: "store_hq", pos_id: "pos_temp" })
      },
      env
    );
    expect(blocked.status).toBe(403);
    expect(await blocked.json()).toMatchObject({ error: "PASSWORD_CHANGE_REQUIRED" });

    const initialPassword = await app.request(
      "/api/auth/change-password",
      {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tempCookie },
        body: JSON.stringify({
          currentPassword: "000000",
          newPassword: "000000",
          confirmPassword: "000000"
        })
      },
      env
    );
    expect(initialPassword.status).toBe(422);
    expect(await initialPassword.json()).toMatchObject({ error: "NEW_IS_INITIAL" });

    const changed = await app.request(
      "/api/auth/change-password",
      {
        method: "POST",
        headers: { "content-type": "application/json", cookie: tempCookie },
        body: JSON.stringify({
          currentPassword: "000000",
          newPassword: "owner1234",
          confirmPassword: "owner1234"
        })
      },
      env
    );
    expect(changed.status).toBe(200);
    const fullCookie = changed.headers.get("set-cookie")?.split(";")[0] ?? "";
    expect(fullCookie).toMatch(/^salon_os_session=/);

    const allowed = await app.request(
      "/api/attendance/qr-ticket",
      {
        method: "POST",
        headers: { "content-type": "application/json", cookie: fullCookie },
        body: JSON.stringify({ store_id: "store_hq", pos_id: "pos_after_change" })
      },
      env
    );
    expect(allowed.status).toBe(201);
  });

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

    await db.exec(`
      INSERT INTO staff (id, staff_no, preferred_name, nationality, residency_status, primary_store_id, status)
      VALUES ('staff_report', 'R001', 'Report Staff', 'SG', 'citizen', 'store_hq', 'active');
    `);

    const customer = await app.request(
      "/api/customers",
      {
        method: "POST",
        headers: await ownerHeaders(),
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
        headers: await ownerHeaders(),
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
        headers: await ownerHeaders(),
        body: JSON.stringify({
          store_id: "store_hq",
          customer_id: customerBody.customer.id,
          appointment_id: appointmentBody.appointment.id,
          business_date: "2026-05-01",
          items: [
            {
              item_type: "service",
              description_snapshot: "Hair cut",
              staff_id: "staff_report",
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
        headers: await ownerHeaders(),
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
      { method: "POST", headers: await ownerHeaders() },
      env
    );
    expect(close.status).toBe(200);
    const closeBody = (await close.json()) as { order: { status: string; balance_due_cents: number } };
    expect(closeBody.order.status).toBe("closed");
    expect(closeBody.order.balance_due_cents).toBe(0);

    const orders = await app.request(
      "/api/orders?storeId=store_hq&from=2026-05-01&to=2026-05-31&page=1&limit=20",
      { headers: await ownerHeaders() },
      env
    );
    expect(orders.status).toBe(200);
    expect(await orders.json()).toMatchObject({
      total: 1,
      page: 1,
      limit: 20,
      items: [
        {
          id: orderBody.order.id,
          order_number: expect.stringMatching(/^SO-20260501-/),
          customer_name: "Alice Tan",
          store_id: "store_hq",
          kind: "consume",
          status: "posted",
          net_cents: "3000",
          is_refund: 0
        }
      ]
    });

    const orderDetail = await app.request(
      `/api/orders/${orderBody.order.id}`,
      { headers: await ownerHeaders() },
      env
    );
    expect(orderDetail.status).toBe(200);
    expect(await orderDetail.json()).toMatchObject({
      ok: true,
      id: orderBody.order.id,
      customer_name: "Alice Tan",
      kind: "consume",
      status: "posted",
      net_cents: "3000",
      items: [
        {
          name: "Hair cut",
          quantity: 1,
          line_total_cents: "3000"
        }
      ],
      payments: [
        {
          method_id: "pay_cash",
          amount_cents: "3000"
        }
      ]
    });

    const report = await app.request(
      "/api/reports/revenue?from=2026-05-01&to=2026-05-31&groupBy=day&storeId=store_hq",
      { headers: await ownerHeaders() },
      env
    );
    expect(report.status).toBe(200);
    const reportBody = (await report.json()) as {
      groupBy: string;
      rows: Array<{ period: string; net_cents: string; gross_cents: string; txn_count: number }>;
    };
    expect(reportBody.groupBy).toBe("day");
    expect(reportBody.rows[0]).toMatchObject({
      period: "2026-05-01",
      net_cents: "3000",
      gross_cents: "3000",
      txn_count: 1
    });

    const storeRevenue = await app.request(
      "/api/reports/revenue?from=2026-05-01&to=2026-05-31&groupBy=store&storeId=store_hq",
      { headers: await ownerHeaders() },
      env
    );
    expect(storeRevenue.status).toBe(200);
    expect(await storeRevenue.json()).toMatchObject({
      groupBy: "store",
      rows: [
        {
          store_id: "store_hq",
          net_cents: "3000",
          consume_cents: "3000",
          txn_count: 1
        }
      ]
    });

    const paymentMethods = await app.request(
      "/api/reports/revenue?from=2026-05-01&to=2026-05-31&groupBy=payment_method&storeId=store_hq",
      { headers: await ownerHeaders() },
      env
    );
    expect(paymentMethods.status).toBe(200);
    expect(await paymentMethods.json()).toMatchObject({
      groupBy: "payment_method",
      rows: [
        {
          payment_method: "pay_cash",
          amount_cents: "3000",
          txn_count: 1,
          share_pct: 100
        }
      ]
    });

    const members = await app.request(
      "/api/members?storeId=store_hq&page=1&limit=20",
      { headers: await ownerHeaders() },
      env
    );
    expect(members.status).toBe(200);
    expect(await members.json()).toMatchObject({
      total: 1,
      page: 1,
      limit: 20,
      items: [
        {
          id: customerBody.customer.id,
          name: "Alice Tan",
          phone: "+6590000000",
          total_spent_cents: "3000",
          last_visit_date: "2026-05-01"
        }
      ]
    });

    const memberDetail = await app.request(
      `/api/members/${customerBody.customer.id}`,
      { headers: await ownerHeaders() },
      env
    );
    expect(memberDetail.status).toBe(200);
    expect(await memberDetail.json()).toMatchObject({
      ok: true,
      customer: {
        id: customerBody.customer.id,
        display_name: "Alice Tan",
        home_store_id: "store_hq"
      },
      metrics: {
        total_spent_cents: "3000",
        order_count: 1,
        last_visit_date: "2026-05-01"
      },
      orders: [
        {
          id: orderBody.order.id,
          total_cents: 3000
        }
      ]
    });

    const staffPerformance = await app.request(
      "/api/reports/staff/performance?from=2026-05-01&to=2026-05-31&storeId=store_hq",
      { headers: await ownerHeaders() },
      env
    );
    expect(staffPerformance.status).toBe(200);
    const performanceBody = (await staffPerformance.json()) as {
      rows: Array<{ staff_id: string; revenue_cents: string; order_count: number }>;
    };
    expect(performanceBody.rows[0]).toMatchObject({
      staff_id: "staff_report",
      revenue_cents: "3000",
      order_count: 1
    });

    const staffCommission = await app.request(
      "/api/reports/staff/commission?from=2026-05-01&to=2026-05-31&storeId=store_hq",
      { headers: await ownerHeaders() },
      env
    );
    expect(staffCommission.status).toBe(200);
    const commissionBody = (await staffCommission.json()) as {
      rows: Array<{ staff_id: string; revenue_cents: string; commission_cents: string }>;
    };
    expect(commissionBody.rows[0]).toMatchObject({
      staff_id: "staff_report",
      revenue_cents: "3000",
      commission_cents: "0"
    });

    const staffAttendance = await app.request(
      "/api/reports/staff/attendance?from=2026-05-01&to=2026-05-31&storeId=store_hq",
      { headers: await ownerHeaders() },
      env
    );
    expect(staffAttendance.status).toBe(200);
    expect(await staffAttendance.json()).toMatchObject({
      empty_source: true,
      rows: [
        {
          staff_id: "staff_report",
          present_days: 0,
          late_days: 0,
          deduction_cents: 0
        }
      ]
    });

    const employees = await app.request(
      "/api/employees?storeId=store_hq&status=active&page=1&limit=20",
      { headers: await ownerHeaders() },
      env
    );
    expect(employees.status).toBe(200);
    expect(await employees.json()).toMatchObject({
      total: 1,
      page: 1,
      limit: 20,
      items: [
        {
          id: "staff_report",
          code: "R001",
          name: "Report Staff",
          store_id: "store_hq",
          status: "active",
          needs_review: 0,
          source: "master"
        }
      ]
    });

    const employeeDetail = await app.request(
      "/api/employees/staff_report",
      { headers: await ownerHeaders() },
      env
    );
    expect(employeeDetail.status).toBe(200);
    expect(await employeeDetail.json()).toMatchObject({
      id: "staff_report",
      code: "R001",
      name: "Report Staff",
      store_id: "store_hq",
      status: "active",
      needs_review: 0,
      source: "master"
    });
  });

  it("rejects spoofed x-user headers without a signed session", async () => {
    const db = makeDB();
    if (!db) return;
    const env = makeEnv(db);

    const res = await app.request(
      "/api/customers",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-user-id": "usr_owner",
          "x-user-role": "owner",
          "x-user-store-ids": "store_hq",
          "x-user-entity-ids": "ent_main"
        },
        body: JSON.stringify({
          display_name: "Mallory",
          phone_e164: "+6591111111",
          home_store_id: "store_hq"
        })
      },
      env
    );

    expect(res.status).toBe(401);

    const managerToken = await token({
      sub: "usr_manager",
      role: "manager",
      name: "Manager",
      login_name: "manager",
      storeId: "store_hq",
      entityIds: ["ent_main"]
    });
    const spoofStore = await app.request(
      "/api/customers",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${managerToken}`
        },
        body: JSON.stringify({
          display_name: "Mallory",
          phone_e164: "+6591111111",
          home_store_id: "store_other"
        })
      },
      env
    );
    expect(spoofStore.status).toBe(403);

    const scopedStores = await app.request(
      "/api/settings/stores",
      { headers: { authorization: `Bearer ${managerToken}` } },
      env
    );
    expect(scopedStores.status).toBe(200);
    expect(await scopedStores.json()).toMatchObject({
      stores: [{ id: "store_hq" }]
    });
  });

  it("does not let a staff session clock for another staff member", async () => {
    const db = makeDB();
    if (!db) return;
    const env = makeEnv(db);
    db._sqlite.exec(`
      INSERT INTO staff (id, staff_no, preferred_name, nationality, residency_status, primary_store_id, status)
      VALUES
        ('staff_a', 'A001', 'Alice', 'SG', 'citizen', 'store_hq', 'active'),
        ('staff_b', 'B001', 'Bob', 'SG', 'citizen', 'store_hq', 'active');

      INSERT INTO users (id, login_name, display_name, password_hash, password_changed_at, status, staff_id)
      VALUES
        ('usr_staff_a', 'staff.a', 'Staff A', 'hash', '2026-01-01T00:00:00.000Z', 'active', 'staff_a');
    `);

    const staffToken = await token({
      sub: "usr_staff_a",
      role: "staff",
      name: "Staff A",
      login_name: "staff.a",
      storeId: "store_hq",
      entityIds: []
    });

    const posStaff = await app.request(
      "/api/pos/staff",
      { headers: { authorization: `Bearer ${staffToken}` } },
      env
    );
    expect(posStaff.status).toBe(200);
    const posStaffBody = (await posStaff.json()) as { staff: Array<{ id: string; preferred_name: string }> };
    expect(posStaffBody.staff.map((s) => s.id).sort()).toEqual(["staff_a", "staff_b"]);

    const sensitiveStaff = await app.request(
      "/api/staff",
      { headers: { authorization: `Bearer ${staffToken}` } },
      env
    );
    expect(sensitiveStaff.status).toBe(403);

    const impersonation = await app.request(
      "/api/mobile/clock",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${staffToken}`
        },
        body: JSON.stringify({
          staff_id: "staff_b",
          store_id: "store_hq",
          event_type: "clock_in",
          event_at: "2026-05-01T01:00:00.000Z"
        })
      },
      env
    );
    expect(impersonation.status).toBe(403);
    expect(await impersonation.json()).toMatchObject({ error: "STAFF_IMPERSONATION_FORBIDDEN" });

    const validClock = await app.request(
      "/api/attendance/qr-ticket",
      {
        method: "POST",
        headers: await ownerHeaders(),
        body: JSON.stringify({
          store_id: "store_hq",
          pos_id: "pos_test",
          ttl_seconds: 60
        })
      },
      env
    );
    expect(validClock.status).toBe(201);
    const ticketBody = (await validClock.json()) as { qr_payload: string };

    const mobileClock = await app.request(
      "/api/mobile/clock",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${staffToken}`
        },
        body: JSON.stringify({
          qr: ticketBody.qr_payload,
          device_fingerprint: "fp_staff_a_phone",
          device_info: { ua: "vitest", platform: "node" },
          gps: { lat: 1.3001, lng: 103.8001, accuracy: 20 },
          event_type: "clock_in",
          event_at: "2026-05-01T01:00:00.000Z"
        })
      },
      env
    );
    expect(mobileClock.status).toBe(200);
    const mobileClockBody = (await mobileClock.json()) as {
      flagged: boolean;
      confidence: number;
      anomaly_count: number;
    };
    expect(mobileClockBody.flagged).toBe(true);
    expect(mobileClockBody.confidence).toBe(80);
    expect(mobileClockBody.anomaly_count).toBe(1);

    const row = await db
      .prepare("SELECT staff_id, qr_ticket_id, confidence_score FROM attendance_logs WHERE event_type = 'clock_in'")
      .first<{ staff_id: string; qr_ticket_id: string; confidence_score: number }>();
    expect(row?.staff_id).toBe("staff_a");
    expect(row?.qr_ticket_id).toMatch(/^attqr_/);
    expect(row?.confidence_score).toBe(80);

    const binding = await db
      .prepare("SELECT trust_status FROM staff_device_bindings WHERE staff_id = ? AND device_fingerprint = ?")
      .bind("staff_a", "fp_staff_a_phone")
      .first<{ trust_status: string }>();
    expect(binding?.trust_status).toBe("pending");

    const anomaly = await db
      .prepare("SELECT id, anomaly_type, severity FROM attendance_anomalies WHERE staff_id = ?")
      .bind("staff_a")
      .first<{ id: string; anomaly_type: string; severity: string }>();
    expect(anomaly).toMatchObject({ anomaly_type: "new_device", severity: "medium" });

    const anomalyList = await app.request(
      "/api/attendance/anomalies?storeId=store_hq",
      { headers: await ownerHeaders() },
      env
    );
    expect(anomalyList.status).toBe(200);
    const anomalyListBody = (await anomalyList.json()) as {
      anomalies: Array<{
        id: string;
        staff_name: string | null;
        store_name: string | null;
        event_type: string | null;
        confidence_score: number | null;
      }>;
    };
    expect(anomalyListBody.anomalies).toHaveLength(1);
    expect(anomalyListBody.anomalies[0]).toMatchObject({
      id: anomaly?.id,
      staff_name: "Alice",
      event_type: "clock_in",
      confidence_score: 80
    });
    expect(anomalyListBody.anomalies[0]?.store_name).toBeTruthy();

    const resolved = await app.request(
      `/api/attendance/anomalies/${anomaly?.id}`,
      {
        method: "PATCH",
        headers: await ownerHeaders(),
        body: JSON.stringify({ resolution_note: "manager checked CCTV" })
      },
      env
    );
    expect(resolved.status).toBe(200);
    expect(await resolved.json()).toMatchObject({
      ok: true,
      anomaly: {
        id: anomaly?.id,
        resolved_by: "usr_owner",
        resolution_note: "manager checked CCTV"
      }
    });

    const openList = await app.request(
      "/api/attendance/anomalies?storeId=store_hq",
      { headers: await ownerHeaders() },
      env
    );
    expect(openList.status).toBe(200);
    expect((await openList.json()) as { anomalies: unknown[] }).toMatchObject({
      anomalies: []
    });

    const replay = await app.request(
      "/api/mobile/clock",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${staffToken}`
        },
        body: JSON.stringify({
          qr: ticketBody.qr_payload,
          device_fingerprint: "fp_staff_a_phone",
          device_info: { ua: "vitest", platform: "node" },
          gps: { lat: 1.3001, lng: 103.8001, accuracy: 20 },
          event_type: "clock_out",
          event_at: "2026-05-01T10:00:00.000Z"
        })
      },
      env
    );
    expect(replay.status).toBe(403);
    expect(await replay.json()).toMatchObject({ error: "CLOCK_TICKET_INVALID" });
  });

  it("registers a native POS terminal and requires its secret for terminal QR tickets", async () => {
    const db = makeDB();
    if (!db) return;
    const env = makeEnv(db);

    const registered = await app.request(
      "/api/pos/terminals/register",
      {
        method: "POST",
        headers: await ownerHeaders(),
        body: JSON.stringify({
          store_id: "store_hq",
          terminal_code: "front-desk-01",
          native_device_fingerprint: "native-fp-001",
          native_snapshot: {
            hostname: "front-desk-pc",
            platform: "win32",
            capabilities: { wifiScan: true, bluetoothScan: true }
          },
          has_terminal_secret: false
        })
      },
      env
    );
    expect(registered.status).toBe(201);
    const registeredBody = (await registered.json()) as {
      terminal: { id: string; terminal_code: string };
      terminal_secret: string;
    };
    expect(registeredBody.terminal.id).toMatch(/^posterm_/);
    expect(registeredBody.terminal_secret).toMatch(/^possec_/);

    const heartbeat = await app.request(
      "/api/pos/terminals/heartbeat",
      {
        method: "POST",
        headers: await ownerHeaders(),
        body: JSON.stringify({
          terminal_id: registeredBody.terminal.id,
          terminal_secret: registeredBody.terminal_secret,
          native_snapshot: { hostname: "front-desk-pc", wifi: { supported: true } }
        })
      },
      env
    );
    expect(heartbeat.status).toBe(200);

    const wrongSecret = await app.request(
      "/api/attendance/qr-ticket",
      {
        method: "POST",
        headers: await ownerHeaders(),
        body: JSON.stringify({
          store_id: "store_hq",
          terminal_id: registeredBody.terminal.id,
          terminal_secret: "wrong",
          ttl_seconds: 60
        })
      },
      env
    );
    expect(wrongSecret.status).toBe(403);
    expect(await wrongSecret.json()).toMatchObject({ error: "POS_TERMINAL_SECRET_INVALID" });

    const ticket = await app.request(
      "/api/attendance/qr-ticket",
      {
        method: "POST",
        headers: await ownerHeaders(),
        body: JSON.stringify({
          store_id: "store_hq",
          terminal_id: registeredBody.terminal.id,
          terminal_secret: registeredBody.terminal_secret,
          ttl_seconds: 60
        })
      },
      env
    );
    expect(ticket.status).toBe(201);
    const ticketRow = await db
      .prepare("SELECT pos_id FROM attendance_qr_tickets ORDER BY created_at DESC LIMIT 1")
      .first<{ pos_id: string }>();
    expect(ticketRow?.pos_id).toBe(registeredBody.terminal.id);
  });

  it("calculates attendance deductions into payroll and locks source rows", async () => {
    const db = makeDB();
    if (!db) return;
    const env = makeEnv(db);
    db._sqlite.exec(`
      INSERT INTO staff (id, staff_no, preferred_name, nationality, residency_status, primary_store_id, status)
      VALUES ('staff_payroll', 'P001', 'Payroll Staff', 'SG', 'citizen', 'store_hq', 'active');

      INSERT INTO staff_employment_terms (
        id, staff_id, entity_id, employment_type, pay_type, basic_salary_cents,
        hourly_rate_cents, daily_rate_cents, ot_multiplier_bps, standard_hours_per_week,
        cpf_status, sdl_exempt, effective_from
      ) VALUES (
        'term_payroll', 'staff_payroll', 'ent_main', 'full_time', 'monthly', 300000,
        0, 0, 15000, 44, 'exempt', 0, '2026-05-01'
      );

      INSERT INTO staff_shifts (
        id, staff_id, store_id, shift_date, start_at, end_at, break_minutes,
        status, published_at
      ) VALUES (
        'shift_payroll_1', 'staff_payroll', 'store_hq', '2026-05-01',
        '2026-05-01T09:00:00.000Z', '2026-05-01T18:00:00.000Z', 60,
        'published', '2026-04-30T00:00:00.000Z'
      );
    `);

    const clockIn = await app.request(
      "/api/attendance/fix",
      {
        method: "POST",
        headers: await ownerHeaders(),
        body: JSON.stringify({
          staff_id: "staff_payroll",
          store_id: "store_hq",
          event_type: "clock_in",
          event_at: "2026-05-01T09:20:00.000Z",
          reason: "test clock in"
        })
      },
      env
    );
    expect(clockIn.status).toBe(200);

    const clockOut = await app.request(
      "/api/attendance/fix",
      {
        method: "POST",
        headers: await ownerHeaders(),
        body: JSON.stringify({
          staff_id: "staff_payroll",
          store_id: "store_hq",
          event_type: "clock_out",
          event_at: "2026-05-01T17:30:00.000Z",
          reason: "test clock out"
        })
      },
      env
    );
    expect(clockOut.status).toBe(200);
    expect(await clockOut.json()).toMatchObject({
      attendance_day: {
        scheduled_minutes: 480,
        worked_minutes: 430,
        late_minutes: 15,
        early_leave_minutes: 25,
        status: "complete"
      }
    });

    const createRun = await app.request(
      "/api/payroll/runs",
      {
        method: "POST",
        headers: await ownerHeaders(),
        body: JSON.stringify({
          entity_id: "ent_main",
          store_id: "store_hq",
          period_start: "2026-05-01",
          period_end: "2026-05-31"
        })
      },
      env
    );
    expect(createRun.status).toBe(201);
    const createRunBody = (await createRun.json()) as { payroll_run: { id: string } };

    const detail = await app.request(
      `/api/payroll/runs/${createRunBody.payroll_run.id}`,
      { headers: await ownerHeaders() },
      env
    );
    expect(detail.status).toBe(200);
    const detailBody = (await detail.json()) as {
      payroll_items: Array<{
        staff_id: string;
        basic_pay_cents: number;
        deduction_cents: number;
        gross_pay_cents: number;
        attendance_summary_json: string;
      }>;
    };
    const item = detailBody.payroll_items.find((row) => row.staff_id === "staff_payroll");
    expect(item).toMatchObject({
      basic_pay_cents: 300000,
      deduction_cents: 17125,
      gross_pay_cents: 282875
    });
    expect(JSON.parse(item?.attendance_summary_json ?? "{}")).toMatchObject({
      scheduled_days: 1,
      worked_days: 1,
      late_minutes: 15,
      early_leave_minutes: 25,
      late_deduction_cents: 1500,
      early_leave_deduction_cents: 15625,
      deduction_cents: 17125
    });

    const locked = await app.request(
      `/api/payroll/runs/${createRunBody.payroll_run.id}/lock`,
      { method: "POST", headers: await ownerHeaders() },
      env
    );
    expect(locked.status).toBe(200);
    const attendance = await db
      .prepare("SELECT status, locked_by_payroll_run_id FROM attendance_days WHERE staff_id = ?")
      .bind("staff_payroll")
      .first<{ status: string; locked_by_payroll_run_id: string }>();
    expect(attendance).toMatchObject({
      status: "locked",
      locked_by_payroll_run_id: createRunBody.payroll_run.id
    });
  });
});
