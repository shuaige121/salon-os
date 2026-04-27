import { describe, expect, it } from "vitest";
import { Hono } from "hono";

/**
 * Smoke test proving the vitest harness is wired up and that a Hono handler
 * shaped like the real `/health` route can be invoked in-process, without
 * needing a full Miniflare / workerd runtime.
 *
 * We do NOT import `api/src/index.ts` directly because it references
 * Cloudflare `Env` bindings (D1, KV, R2) that only exist inside wrangler.
 * Once a Wave 2 contract introduces a proper test harness with Miniflare,
 * swap this for a real mount of the app and remove the duplicated route.
 */
describe("/health", () => {
  it("returns 200 and reports service metadata", async () => {
    const app = new Hono();
    app.get("/health", (c) =>
      c.json({
        ok: true,
        ts: new Date().toISOString(),
        env: "test",
        probes: { kv: true, db: true }
      })
    );

    const res = await app.request("/health");
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      ok: boolean;
      ts: string;
      env: string;
      probes: { kv: boolean; db: boolean };
    };

    expect(body.ok).toBe(true);
    expect(body.env).toBe("test");
    expect(body.probes.kv).toBe(true);
    expect(body.probes.db).toBe(true);
    expect(typeof body.ts).toBe("string");
  });
});
