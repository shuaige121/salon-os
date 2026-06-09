import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { MiddlewareHandler } from 'hono';
import { pool, dbPing } from './db.ts';
import { signToken, verifyToken, verifyPassword, hashPassword, type Claims } from './auth.ts';
import { nricForRole, mobileForRole } from './redact.ts';

const ALLOWED = (
  process.env.CORS_ORIGINS ||
  'https://salonosg.com,https://www.salonosg.com,https://sales.salonosg.com,https://sample.salonosg.com,http://localhost:3000'
)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const app = new Hono<{ Variables: { claims: Claims } }>();

// Fixed allow-list CORS — NEVER reflect arbitrary origins (the old Worker did
// `origin: (o) => o` + credentials:true, i.e. every site was a trusted origin).
app.use(
  '*',
  cors({
    origin: (o) => (ALLOWED.includes(o) ? o : null),
    credentials: true,
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Authorization', 'Content-Type']
  })
);

const requireAuth: MiddlewareHandler<{ Variables: { claims: Claims } }> = async (c, next) => {
  const h = c.req.header('Authorization') || '';
  const claims = verifyToken(h.startsWith('Bearer ') ? h.slice(7) : '');
  if (!claims) return c.json({ ok: false, error: 'UNAUTHORIZED' }, 401);
  c.set('claims', claims);
  await next();
};

app.get('/health', async (c) => {
  const db = await dbPing();
  return c.json({ ok: db, ts: new Date().toISOString(), db }, db ? 200 : 503);
});

app.post('/auth/login', async (c) => {
  const body = await c.req.json().catch(() => ({}) as Record<string, unknown>);
  const username = String(body.username ?? '');
  const password = String(body.password ?? '');
  if (!username || !password) return c.json({ ok: false, error: 'BAD_REQUEST' }, 400);
  const { rows } = await pool.query(
    'SELECT id, password_hash, role, display_name FROM users WHERE username = $1',
    [username]
  );
  const u = rows[0];
  if (!u || !verifyPassword(password, u.password_hash)) {
    return c.json({ ok: false, error: 'INVALID_CREDENTIALS' }, 401);
  }
  const token = signToken({ sub: u.id, role: u.role, name: u.display_name });
  return c.json({ ok: true, token, role: u.role, name: u.display_name });
});

// Public demo login — no credentials. Anyone can enter; pick a role to show the
// RBAC/PII redaction live (finance sees full NRIC, staff sees masked).
app.post('/auth/demo', async (c) => {
  const body = await c.req.json().catch(() => ({}) as Record<string, unknown>);
  const allowed = ['boss', 'finance', 'manager', 'staff'] as const;
  const role = (allowed as readonly string[]).includes(String(body.role))
    ? (body.role as Claims['role'])
    : 'boss';
  const token = signToken({ sub: 'usr_demo', role, name: 'Demo User' });
  return c.json({ ok: true, token, role, name: 'Demo User', demo: true });
});

app.get('/me', requireAuth, (c) => c.json({ ok: true, ...c.get('claims') }));

app.get('/stores', requireAuth, async (c) => {
  const { rows } = await pool.query('SELECT id, code, name FROM stores ORDER BY id');
  return c.json({ ok: true, data: rows });
});

app.get('/employees', requireAuth, async (c) => {
  const { role } = c.get('claims');
  const { rows } = await pool.query(
    `SELECT id, name, mobile, nric, nationality, primary_store_id, status, role,
            hired_at, monthly_base_cents, levy_cents_monthly
       FROM employees ORDER BY id`
  );
  const data = rows.map((e) => ({
    ...e,
    nric: nricForRole(e.nric, role), // redacted server-side, before leaving the box
    mobile: mobileForRole(e.mobile, role)
  }));
  return c.json({ ok: true, data });
});

// Create an employee AND a loginable user account. This is what makes the demo a
// real, independent sandbox: the new staff member can actually log in with these
// credentials (and an auto NRIC so the PII-redaction demo has something to mask).
app.post('/employees', requireAuth, async (c) => {
  const b = await c.req.json().catch(() => ({}) as Record<string, unknown>);
  const name = String(b.name ?? '').trim();
  const username = String(b.username ?? '').trim().toLowerCase();
  const password = String(b.password ?? '');
  if (!name) return c.json({ ok: false, error: 'NAME_REQUIRED' }, 400);
  if (!username || password.length < 4)
    return c.json({ ok: false, error: 'CREDENTIALS_REQUIRED' }, 400);

  const taken = await pool.query('SELECT 1 FROM users WHERE username = $1', [username]);
  if (taken.rows[0]) return c.json({ ok: false, error: 'USERNAME_TAKEN' }, 409);

  const roles = ['staff', 'manager', 'finance', 'boss'];
  const role = roles.includes(String(b.role)) ? String(b.role) : 'staff';
  const nats = ['SGP', 'MYS', 'CHN', 'other'];
  const nationality = nats.includes(String(b.nationality)) ? String(b.nationality) : 'SGP';

  const maxr = await pool.query(
    `SELECT id FROM employees WHERE id ~ '^E[0-9]+$' ORDER BY (substring(id from 2))::int DESC LIMIT 1`
  );
  const nextNum = maxr.rows[0] ? parseInt(String(maxr.rows[0].id).slice(1), 10) + 1 : 1;
  const empId = 'E' + String(nextNum).padStart(3, '0');

  const prefix = nationality === 'SGP' ? 'S' : nationality === 'other' ? 'F' : 'G';
  const digits = String(1000000 + ((nextNum * 7919) % 9000000)).slice(-7);
  const letter = 'ABCDEFGHJKLMNPQRTUVWX'[nextNum % 21] ?? 'X';
  const nric = `${prefix}${digits}${letter}`;

  await pool.query(
    `INSERT INTO employees (id, name, mobile, nric, nationality, primary_store_id, role, hired_at, monthly_base_cents)
     VALUES ($1,$2,$3,$4,$5,$6,$7,CURRENT_DATE,$8)`,
    [empId, name, String(b.mobile ?? ''), nric, nationality, b.storeId ?? null, role, b.monthlyBaseCents ?? null]
  );
  await pool.query(
    `INSERT INTO users (id, username, password_hash, role, display_name)
     VALUES ($1,$2,$3,$4,$5)`,
    ['usr_' + empId.toLowerCase(), username, hashPassword(password), role, name]
  );
  return c.json({ ok: true, id: empId, username, role });
});

app.get('/members', requireAuth, async (c) => {
  const { role } = c.get('claims');
  const { rows } = await pool.query(
    `SELECT id, name, mobile, nric_last4, gender, store_id, balance_cents, points,
            rfm_bucket, joined_at
       FROM members ORDER BY id LIMIT 500`
  );
  const data = rows.map((m) => ({ ...m, mobile: mobileForRole(m.mobile, role) }));
  return c.json({ ok: true, data });
});

app.get('/members/:id', requireAuth, async (c) => {
  const { role } = c.get('claims');
  const { rows } = await pool.query(
    `SELECT id, name, mobile, nric_last4, gender, store_id, balance_cents, points,
            rfm_bucket, joined_at
       FROM members WHERE id = $1`,
    [c.req.param('id')]
  );
  const m = rows[0];
  if (!m) return c.json({ ok: false, error: 'NOT_FOUND' }, 404);
  return c.json({ ok: true, data: { ...m, mobile: mobileForRole(m.mobile, role) } });
});

// Create a member — persists to Postgres (interactive demo).
app.post('/members', requireAuth, async (c) => {
  const b = await c.req.json().catch(() => ({}) as Record<string, unknown>);
  const name = String(b.name ?? '').trim();
  if (!name) return c.json({ ok: false, error: 'NAME_REQUIRED' }, 400);
  const id = 'M' + Date.now().toString(36) + Math.floor(performance.now()).toString(36);
  const mobile = String(b.mobile ?? '');
  const nricLast4 = String(b.nricLast4 ?? '').replace(/\D/g, '').slice(-4);
  await pool.query(
    `INSERT INTO members (id, name, mobile, nric_last4, gender, store_id, balance_cents, points, rfm_bucket, joined_at)
     VALUES ($1, $2, $3, $4, $5, $6, 0, 0, 'New', CURRENT_DATE)`,
    [id, name, mobile, nricLast4, b.gender ?? null, b.storeId ?? null]
  );
  return c.json({ ok: true, id });
});

// Top up a member's stored value — persists (interactive demo).
app.post('/members/:id/topup', requireAuth, async (c) => {
  const b = await c.req.json().catch(() => ({}) as Record<string, unknown>);
  const amountCents = Math.max(0, Math.round(Number(b.amountCents) || 0));
  if (amountCents <= 0) return c.json({ ok: false, error: 'BAD_AMOUNT' }, 400);
  const { rows } = await pool.query(
    'UPDATE members SET balance_cents = balance_cents + $2 WHERE id = $1 RETURNING balance_cents',
    [c.req.param('id'), amountCents]
  );
  if (!rows[0]) return c.json({ ok: false, error: 'NOT_FOUND' }, 404);
  return c.json({ ok: true, balanceCents: Number(rows[0].balance_cents) });
});

// ── Orders (POS) ────────────────────────────────────────────────────────────
type CartItem = { name?: string; qty?: number; unitPriceCents?: number };
type Payment = { method?: string; amountCents?: number };

// Create a real order. Card-balance payments deduct the member's stored value in
// the SAME transaction as the insert (so a failed balance check rolls back).
app.post('/orders', requireAuth, async (c) => {
  const b = await c.req.json().catch(() => ({}) as Record<string, unknown>);
  const items: CartItem[] = Array.isArray(b.items) ? (b.items as CartItem[]) : [];
  const payments: Payment[] = Array.isArray(b.payments) ? (b.payments as Payment[]) : [];
  const memberId = b.memberId ? String(b.memberId) : null;
  const itemsTotal = items.reduce(
    (s, it) => s + Math.round(Number(it.unitPriceCents) || 0) * Math.max(1, Math.round(Number(it.qty) || 1)),
    0
  );
  const totalCents = itemsTotal || Math.round(Number(b.totalCents) || 0);
  if (totalCents <= 0) return c.json({ ok: false, error: 'EMPTY_ORDER' }, 400);
  const gstCents = Math.round((totalCents * 9) / 109);
  const cardPay = payments
    .filter((p) => p.method === 'card_balance')
    .reduce((s, p) => s + Math.max(0, Math.round(Number(p.amountCents) || 0)), 0);
  const orderId = 'O' + Date.now().toString(36) + Math.floor(performance.now()).toString(36);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let memberBalanceCents: number | null = null;
    if (cardPay > 0) {
      if (!memberId) throw new Error('NO_MEMBER');
      const mr = await client.query('SELECT balance_cents FROM members WHERE id = $1 FOR UPDATE', [memberId]);
      if (!mr.rows[0]) throw new Error('MEMBER_NOT_FOUND');
      if (Number(mr.rows[0].balance_cents) < cardPay) throw new Error('INSUFFICIENT_BALANCE');
      const ur = await client.query(
        'UPDATE members SET balance_cents = balance_cents - $2 WHERE id = $1 RETURNING balance_cents',
        [memberId, cardPay]
      );
      memberBalanceCents = Number(ur.rows[0].balance_cents);
    }
    await client.query(
      `INSERT INTO orders (id, member_id, store_id, employee_id, total_cents, gst_cents, items_json, payments_json)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [orderId, memberId, b.storeId ?? null, b.employeeId ?? null, totalCents, gstCents, JSON.stringify(items), JSON.stringify(payments)]
    );
    await client.query('COMMIT');
    return c.json({ ok: true, id: orderId, totalCents, gstCents, memberBalanceCents });
  } catch (e) {
    await client.query('ROLLBACK');
    const msg = (e as Error).message;
    const known = ['NO_MEMBER', 'MEMBER_NOT_FOUND', 'INSUFFICIENT_BALANCE'];
    return c.json({ ok: false, error: known.includes(msg) ? msg : 'ORDER_FAILED' }, known.includes(msg) ? 400 : 500);
  } finally {
    client.release();
  }
});

app.get('/orders', requireAuth, async (c) => {
  const limit = Math.min(50, Math.max(1, Number(c.req.query('limit')) || 20));
  const { rows } = await pool.query(
    `SELECT id, member_id, store_id, employee_id, total_cents, gst_cents, items_json, payments_json, created_at
       FROM orders ORDER BY created_at DESC LIMIT $1`,
    [limit]
  );
  return c.json({ ok: true, data: rows });
});

// Live summary numbers for the reports/dashboard screens.
app.get('/reports/overview', requireAuth, async (c) => {
  const q = await pool.query(`
    SELECT
      (SELECT COALESCE(SUM(total_cents),0) FROM orders) AS revenue_cents,
      (SELECT COUNT(*) FROM orders) AS order_count,
      (SELECT COUNT(*) FROM members) AS member_count,
      (SELECT COUNT(*) FROM employees) AS employee_count,
      (SELECT COALESCE(SUM(balance_cents),0) FROM members) AS card_liability_cents
  `);
  const r = q.rows[0];
  return c.json({
    ok: true,
    data: {
      revenueCents: Number(r.revenue_cents),
      orderCount: Number(r.order_count),
      memberCount: Number(r.member_count),
      employeeCount: Number(r.employee_count),
      cardLiabilityCents: Number(r.card_liability_cents)
    }
  });
});

app.get('/orders/:id', requireAuth, async (c) => {
  const { rows } = await pool.query(
    `SELECT id, member_id, store_id, employee_id, total_cents, gst_cents, items_json, payments_json, created_at
       FROM orders WHERE id = $1`,
    [c.req.param('id')]
  );
  if (!rows[0]) return c.json({ ok: false, error: 'NOT_FOUND' }, 404);
  return c.json({ ok: true, data: rows[0] });
});

// ── Attendance (punch clock) ─────────────────────────────────────────────────
app.post('/attendance/clock', requireAuth, async (c) => {
  const b = await c.req.json().catch(() => ({}) as Record<string, unknown>);
  const id = 'att_' + Date.now().toString(36) + Math.floor(performance.now()).toString(36);
  const kind = b.kind === 'out' ? 'out' : 'in';
  const confidence = Math.max(0, Math.min(100, Math.round(Number(b.confidence) || 100)));
  const flagged = confidence < 70 || b.flagged === true;
  await pool.query(
    `INSERT INTO attendance (id, employee_id, employee_name, store_id, kind, confidence, flagged, signals_json)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      id,
      b.employeeId ?? c.get('claims').sub,
      String(b.employeeName ?? c.get('claims').name ?? ''),
      b.storeId ?? null,
      kind,
      confidence,
      flagged,
      JSON.stringify(b.signals ?? {})
    ]
  );
  return c.json({ ok: true, id, kind, confidence, flagged });
});

app.get('/attendance', requireAuth, async (c) => {
  const limit = Math.min(200, Math.max(1, Number(c.req.query('limit')) || 60));
  const { rows } = await pool.query(
    `SELECT id, employee_id, employee_name, store_id, punched_at, kind, confidence, flagged, signals_json
       FROM attendance ORDER BY punched_at DESC LIMIT $1`,
    [limit]
  );
  return c.json({ ok: true, data: rows });
});

// ── Schemes (cards / packages / coupons / gifts …) ───────────────────────────
app.get('/schemes', requireAuth, async (c) => {
  const kind = c.req.query('kind');
  const { rows } = kind
    ? await pool.query(
        'SELECT id, kind, name, data_json, active, created_at FROM schemes WHERE kind = $1 ORDER BY created_at DESC',
        [kind]
      )
    : await pool.query('SELECT id, kind, name, data_json, active, created_at FROM schemes ORDER BY created_at DESC');
  return c.json({ ok: true, data: rows });
});

app.post('/schemes', requireAuth, async (c) => {
  const b = await c.req.json().catch(() => ({}) as Record<string, unknown>);
  const kind = String(b.kind ?? '').trim();
  const name = String(b.name ?? '').trim();
  if (!kind || !name) return c.json({ ok: false, error: 'KIND_NAME_REQUIRED' }, 400);
  // Accept a client-generated id so optimistic UI ids match the server row.
  const id = b.id ? String(b.id) : 'sch_' + Date.now().toString(36) + Math.floor(performance.now()).toString(36);
  await pool.query(
    `INSERT INTO schemes (id, kind, name, data_json, active) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, data_json = EXCLUDED.data_json, active = EXCLUDED.active`,
    [id, kind, name, JSON.stringify(b.data ?? {}), b.active === false ? false : true]
  );
  return c.json({ ok: true, id });
});

app.patch('/schemes/:id', requireAuth, async (c) => {
  const b = await c.req.json().catch(() => ({}) as Record<string, unknown>);
  const { rows } = await pool.query(
    `UPDATE schemes SET
        name = COALESCE($2, name),
        data_json = COALESCE($3, data_json),
        active = COALESCE($4, active)
      WHERE id = $1 RETURNING id`,
    [
      c.req.param('id'),
      b.name !== undefined ? String(b.name) : null,
      b.data !== undefined ? JSON.stringify(b.data) : null,
      typeof b.active === 'boolean' ? b.active : null
    ]
  );
  if (!rows[0]) return c.json({ ok: false, error: 'NOT_FOUND' }, 404);
  return c.json({ ok: true, id: rows[0].id });
});

app.delete('/schemes/:id', requireAuth, async (c) => {
  await pool.query('DELETE FROM schemes WHERE id = $1', [c.req.param('id')]);
  return c.json({ ok: true });
});

// Real report aggregations (computed from the live DB).
app.get('/reports/rfm', requireAuth, async (c) => {
  const { rows } = await pool.query(`
    SELECT COALESCE(rfm_bucket,'Others') AS bucket, COUNT(*) AS count,
           COALESCE(ROUND(AVG(balance_cents)),0) AS avg_balance_cents,
           COALESCE(ROUND(AVG(points)),0) AS avg_points
      FROM members GROUP BY COALESCE(rfm_bucket,'Others') ORDER BY COUNT(*) DESC`);
  return c.json({
    ok: true,
    data: rows.map((r) => ({
      bucket: r.bucket,
      count: Number(r.count),
      avgBalanceCents: Number(r.avg_balance_cents),
      avgPoints: Number(r.avg_points)
    }))
  });
});

app.get('/reports/store-pnl', requireAuth, async (c) => {
  const { rows } = await pool.query(`
    SELECT s.id, s.name,
           COALESCE(SUM(o.total_cents),0) AS revenue_cents,
           COUNT(o.id) AS order_count,
           COALESCE(SUM(o.gst_cents),0) AS gst_cents
      FROM stores s LEFT JOIN orders o ON o.store_id = s.id
     GROUP BY s.id, s.name ORDER BY revenue_cents DESC`);
  return c.json({
    ok: true,
    data: rows.map((r) => ({
      id: r.id,
      name: r.name,
      revenueCents: Number(r.revenue_cents),
      orderCount: Number(r.order_count),
      gstCents: Number(r.gst_cents)
    }))
  });
});

app.get('/reports/employee-pnl', requireAuth, async (c) => {
  const { rows } = await pool.query(`
    SELECT e.id, e.name, e.nationality, e.monthly_base_cents,
           COALESCE(SUM(o.total_cents),0) AS revenue_cents,
           COUNT(o.id) AS order_count
      FROM employees e LEFT JOIN orders o ON o.employee_id = e.id
     GROUP BY e.id, e.name, e.nationality, e.monthly_base_cents
     ORDER BY revenue_cents DESC, e.id`);
  return c.json({
    ok: true,
    data: rows.map((r) => ({
      id: r.id,
      name: r.name,
      nationality: r.nationality,
      monthlyBaseCents: r.monthly_base_cents == null ? null : Number(r.monthly_base_cents),
      revenueCents: Number(r.revenue_cents),
      orderCount: Number(r.order_count)
    }))
  });
});

app.notFound((c) => c.json({ ok: false, error: 'NOT_FOUND' }, 404));
app.onError((err, c) => {
  console.error('UNHANDLED', err);
  // Generic message only — don't leak err.message to the client.
  return c.json({ ok: false, error: 'INTERNAL' }, 500);
});

const port = Number(process.env.PORT || 8200);
serve({ fetch: app.fetch, hostname: '0.0.0.0', port });
console.log(`salon-os api listening on :${port}`);
