/**
 * C8-A2 · `/auth/me` handler accepts HttpOnly cookie.
 *
 * Coverage:
 *   1. Valid `salon_os_session` cookie (HttpOnly) → 200 + session payload.
 *   2. Valid `Authorization: Bearer <jwt>` → 200 + session (backward-compat).
 *   3. Invalid cookie, no Bearer → 401 INVALID_TOKEN (signature fails).
 *   4. Neither cookie nor Bearer → 401 UNAUTHORIZED.
 *
 * Edge-case guards baked in:
 *   - Multi-cookie header (other cookies before/after `salon_os_session`)
 *     must not confuse the name-match — covered in test 1 by shipping a
 *     realistic cookie string.
 *   - Cookie takes precedence over Bearer when both are present — covered
 *     by an extra assertion in test 1's companion test (`both present`).
 *
 * Harness: we mount `handleMe` on a throwaway Hono app with a stubbed
 * `Env` that only sets `JWT_SECRET`. Matches the pattern in `rbac.test.ts`
 * so we can stay in the plain-Node vitest runner (no Miniflare).
 */
import { describe, expect, it } from "vitest";
import { Hono } from "hono";
import type { Env } from "../../src/types";
import { handleMe } from "../../src/auth/handlers";
import { signJwt, type JwtPayload } from "../../src/auth/jwt";

const TEST_JWT_SECRET = "unit-test-secret-dont-use-in-prod";

const TEST_ENV = {
  APP_ENV: "test",
  PUBLIC_BASE_URL: "http://localhost",
  TOKENS: {} as KVNamespace,
  CACHE: {} as KVNamespace,
  IMPORTS: {} as R2Bucket,
  DOCS: {} as R2Bucket,
  RECEIPTS: {} as R2Bucket,
  DB: {} as D1Database,
  JWT_SECRET: TEST_JWT_SECRET
} as const satisfies Env;

function mkApp() {
  const app = new Hono<{ Bindings: Env }>();
  app.get("/auth/me", handleMe);
  return app;
}

async function mkToken(overrides: Partial<JwtPayload> = {}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const payload: JwtPayload = {
    sub: "u-1",
    role: "manager",
    name: "Alice",
    login_name: "alice",
    storeId: "store-A",
    entityIds: ["ent-1", "ent-2"],
    iat: now,
    exp: now + 3600,
    ...overrides
  };
  return await signJwt(payload, TEST_JWT_SECRET);
}

type MeOkBody = {
  ok: true;
  session: {
    userId: string;
    role: string;
    name: string;
    login_name: string;
    storeId: string | null;
    entityIds: string[];
  };
};
type MeErrBody = { ok: false; error: string };

describe("handleMe · cookie + Bearer auth (C8-A2)", () => {
  it("200 + session when a valid salon_os_session cookie is present", async () => {
    const app = mkApp();
    const token = await mkToken();

    // Realistic cookie header: other cookies surround the session one, to
    // prove name-matching is robust against multi-cookie strings.
    const res = await app.request(
      "/auth/me",
      {
        headers: {
          cookie: `theme=dark; salon_os_session=${token}; locale=zh`
        }
      },
      TEST_ENV
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as MeOkBody;
    expect(body.ok).toBe(true);
    expect(body.session.userId).toBe("u-1");
    expect(body.session.role).toBe("manager");
    expect(body.session.name).toBe("Alice");
    expect(body.session.login_name).toBe("alice");
    expect(body.session.storeId).toBe("store-A");
    expect(body.session.entityIds).toEqual(["ent-1", "ent-2"]);
  });

  it("200 + session when a valid Authorization: Bearer is present (backward-compat)", async () => {
    const app = mkApp();
    const token = await mkToken({ sub: "u-bearer", role: "staff", storeId: null });

    const res = await app.request(
      "/auth/me",
      {
        headers: {
          authorization: `Bearer ${token}`
        }
      },
      TEST_ENV
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as MeOkBody;
    expect(body.ok).toBe(true);
    expect(body.session.userId).toBe("u-bearer");
    expect(body.session.role).toBe("staff");
    expect(body.session.storeId).toBeNull();
  });

  it("401 INVALID_TOKEN when cookie value is garbage and no Bearer provided", async () => {
    const app = mkApp();

    const res = await app.request(
      "/auth/me",
      {
        headers: {
          cookie: "salon_os_session=not-a-real-jwt"
        }
      },
      TEST_ENV
    );

    expect(res.status).toBe(401);
    const body = (await res.json()) as MeErrBody;
    expect(body.ok).toBe(false);
    expect(body.error).toBe("INVALID_TOKEN");
  });

  it("401 UNAUTHORIZED when neither cookie nor Bearer is present", async () => {
    const app = mkApp();

    const res = await app.request("/auth/me", {}, TEST_ENV);

    expect(res.status).toBe(401);
    const body = (await res.json()) as MeErrBody;
    expect(body.ok).toBe(false);
    expect(body.error).toBe("UNAUTHORIZED");
  });

  // ── Safety / defense-in-depth guards ────────────────────────────────────

  it("cookie takes precedence over Bearer when both are present", async () => {
    const app = mkApp();
    const cookieTok = await mkToken({ sub: "u-cookie" });
    const bearerTok = await mkToken({ sub: "u-bearer" });

    const res = await app.request(
      "/auth/me",
      {
        headers: {
          cookie: `salon_os_session=${cookieTok}`,
          authorization: `Bearer ${bearerTok}`
        }
      },
      TEST_ENV
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as MeOkBody;
    expect(body.session.userId).toBe("u-cookie");
  });

  it("ignores unrelated cookies and returns 401 UNAUTHORIZED", async () => {
    const app = mkApp();

    const res = await app.request(
      "/auth/me",
      {
        headers: {
          cookie: "theme=dark; locale=zh; marker=1"
        }
      },
      TEST_ENV
    );

    expect(res.status).toBe(401);
    const body = (await res.json()) as MeErrBody;
    expect(body.error).toBe("UNAUTHORIZED");
  });

  it("401 INVALID_TOKEN when the Bearer JWT is valid-shape but signed with a different secret", async () => {
    const app = mkApp();
    const bogus = await signJwt(
      {
        sub: "u-x",
        role: "staff",
        name: "X",
        login_name: "x",
        storeId: null,
        entityIds: [],
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 60
      },
      "WRONG_SECRET"
    );

    const res = await app.request(
      "/auth/me",
      { headers: { authorization: `Bearer ${bogus}` } },
      TEST_ENV
    );

    expect(res.status).toBe(401);
    const body = (await res.json()) as MeErrBody;
    expect(body.error).toBe("INVALID_TOKEN");
  });

  it("tolerates whitespace around cookie pairs (RFC 6265 permissive parse)", async () => {
    const app = mkApp();
    const token = await mkToken();

    const res = await app.request(
      "/auth/me",
      {
        headers: {
          cookie: `theme=dark ;   salon_os_session=${token}  ; locale=zh`
        }
      },
      TEST_ENV
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as MeOkBody;
    expect(body.session.userId).toBe("u-1");
  });
});
