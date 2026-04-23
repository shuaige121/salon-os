import type { Context } from "hono";
import type { Env } from "../types";
import { verifyPassword } from "./pbkdf2";
import { signJwt, verifyJwt, type JwtPayload } from "./jwt";

const WEEK_SEC = 7 * 86400;

type UserRow = {
  id: string;
  login_name: string;
  password_hash: string | null;
  status: string;
  phone_e164: string | null;
  email: string | null;
  employee_id: string | null;
  emp_name: string | null;
};

type RoleRow = { id: string; name: string; rank: number };

export async function handleLogin(c: Context<{ Bindings: Env }>) {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body.login_name !== "string" || typeof body.password !== "string") {
    return c.json({ ok: false, error: "BAD_INPUT" }, 400);
  }
  const login = body.login_name.trim();
  if (!login || !body.password) return c.json({ ok: false, error: "BAD_INPUT" }, 400);

  const user = await c.env.DB.prepare(
    `SELECT u.id, u.login_name, u.password_hash, u.status,
            u.phone_e164, u.email, u.employee_id,
            e.display_name AS emp_name
       FROM sys_users u
  LEFT JOIN emp_employees e ON e.id = u.employee_id
      WHERE u.login_name = ?
      LIMIT 1`
  )
    .bind(login)
    .first<UserRow>();

  if (!user) return c.json({ ok: false, error: "INVALID_CREDENTIALS" }, 401);
  if (user.status !== "active") return c.json({ ok: false, error: "ACCOUNT_LOCKED" }, 401);
  if (!user.password_hash) return c.json({ ok: false, error: "PASSWORD_NOT_SET" }, 401);

  const ok = await verifyPassword(body.password, user.password_hash);
  if (!ok) {
    c.executionCtx.waitUntil(
      c.env.DB.prepare(
        `UPDATE sys_users SET failed_login_count = failed_login_count + 1 WHERE id = ?`
      )
        .bind(user.id)
        .run()
        .catch(() => {})
    );
    return c.json({ ok: false, error: "INVALID_CREDENTIALS" }, 401);
  }

  const role = await c.env.DB.prepare(
    `SELECT r.id, r.name, r.rank
       FROM sys_user_roles ur
       JOIN sys_roles r ON r.id = ur.role_id
      WHERE ur.user_id = ?
      ORDER BY r.rank DESC
      LIMIT 1`
  )
    .bind(user.id)
    .first<RoleRow>();

  const secret = c.env.JWT_SECRET;
  if (!secret) return c.json({ ok: false, error: "SERVER_NOT_CONFIGURED" }, 500);

  const now = Math.floor(Date.now() / 1000);
  const displayName = user.emp_name || user.login_name;
  const payload: JwtPayload = {
    sub: user.id,
    role: role?.id ?? "staff",
    name: displayName,
    login_name: user.login_name,
    iat: now,
    exp: now + WEEK_SEC
  };
  const token = await signJwt(payload, secret);

  c.executionCtx.waitUntil(
    c.env.DB.prepare(
      `UPDATE sys_users
          SET last_login_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
              failed_login_count = 0
        WHERE id = ?`
    )
      .bind(user.id)
      .run()
      .catch(() => {})
  );

  c.header(
    "Set-Cookie",
    `salon_os_session=1; Path=/; Max-Age=${WEEK_SEC}; SameSite=Lax; Secure; Domain=.salonosg.com`
  );

  return c.json({
    ok: true,
    session: {
      userId: user.id,
      role: payload.role,
      name: displayName,
      login_name: user.login_name
    },
    token
  });
}

export async function handleMe(c: Context<{ Bindings: Env }>) {
  const auth = c.req.header("authorization") || "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : null;
  if (!token) return c.json({ ok: false, error: "UNAUTHORIZED" }, 401);
  const secret = c.env.JWT_SECRET;
  if (!secret) return c.json({ ok: false, error: "SERVER_NOT_CONFIGURED" }, 500);
  const payload = await verifyJwt(token, secret);
  if (!payload) return c.json({ ok: false, error: "INVALID_TOKEN" }, 401);
  return c.json({
    ok: true,
    session: {
      userId: payload.sub,
      role: payload.role,
      name: payload.name,
      login_name: payload.login_name
    }
  });
}

export async function handleLogout(c: Context<{ Bindings: Env }>) {
  c.header(
    "Set-Cookie",
    `salon_os_session=; Path=/; Max-Age=0; SameSite=Lax; Secure; Domain=.salonosg.com`
  );
  return c.json({ ok: true });
}
