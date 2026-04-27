// @vitest-environment node
import { describe, it, expect } from "vitest";
import { SignJWT } from "jose";
import { verifyJwt } from "@/lib/auth/verify-jwt";

/**
 * T1 · middleware JWT verification (unlocked after C8-A landed).
 *
 * Runs in the `node` environment (per the file-level pragma above) rather
 * than the config-default `jsdom`. jose captures its own `TextEncoder`
 * and `Uint8Array` constructors at module load; under jsdom those live in
 * a different realm than the test's globals, so `payload instanceof
 * Uint8Array` checks inside jose can fail spuriously. No jsdom APIs are
 * required to exercise the verifier — a pure-JS HS256 round-trip is
 * enough.
 *
 * Exercises the Edge-runtime-safe wrapper around `jose.jwtVerify` that the
 * Next middleware uses to gate authenticated routes. Scenarios are distilled
 * from the C8-A impl's manual-verify and QA's independent-verify harnesses in
 * /tmp/salon-os-recon/{impl-C8-A,qa-C8-A}/*.ts.
 *
 * Covers:
 *   1. Valid HS256 JWT with fresh exp → payload returned with claims.
 *   2. Wrong-secret (tampered) signature → null.
 *   3. Expired (exp in past) → null.
 *   4. Missing `sub` claim → null.
 *   5. Clock-skew: iat > now + 60s → null.
 *   6. Malformed / empty / undefined / null token → null.
 */
const SECRET = "t1-middleware-test-secret-not-used-anywhere-else";
const WRONG_SECRET = "t1-middleware-test-wrong-secret";

function encodeSecret(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

async function signHs256(payload: Record<string, unknown>, opts: {
  sub?: string;
  iat: number;
  exp: number;
  secret?: string;
}): Promise<string> {
  let b = new SignJWT(payload).setProtectedHeader({ alg: "HS256", typ: "JWT" });
  if (opts.sub !== undefined) b = b.setSubject(opts.sub);
  b = b.setIssuedAt(opts.iat).setExpirationTime(opts.exp);
  return b.sign(encodeSecret(opts.secret ?? SECRET));
}

describe("JWT middleware", () => {
  it("verifies a valid HS256 token and returns its payload", async () => {
    const now = Math.floor(Date.now() / 1000);
    const exp = now + 300;
    const token = await signHs256(
      { role: "boss", name: "Test User", login_name: "joe" },
      { sub: "user-123", iat: now, exp }
    );

    const payload = await verifyJwt(token, SECRET);

    expect(payload).not.toBeNull();
    expect(payload!.sub).toBe("user-123");
    expect(payload!.role).toBe("boss");
    expect(payload!.name).toBe("Test User");
    expect(payload!.login_name).toBe("joe");
    expect(payload!.iat).toBe(now);
    expect(payload!.exp).toBe(exp);
  });

  it("rejects a token signed with the wrong secret", async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await signHs256(
      { role: "boss" },
      { sub: "user-x", iat: now, exp: now + 300, secret: WRONG_SECRET }
    );

    const payload = await verifyJwt(token, SECRET);

    expect(payload).toBeNull();
  });

  it("rejects an expired token (exp in the past)", async () => {
    const now = Math.floor(Date.now() / 1000);
    const past = now - 120;
    const token = await signHs256(
      { role: "staff" },
      { sub: "user-exp", iat: past - 600, exp: past }
    );

    const payload = await verifyJwt(token, SECRET);

    expect(payload).toBeNull();
  });

  it("rejects a token missing the `sub` claim", async () => {
    const now = Math.floor(Date.now() / 1000);
    // Intentionally omit setSubject so the compact JWT has no `sub`.
    const token = await signHs256(
      { role: "staff" },
      { iat: now, exp: now + 300 }
    );

    const payload = await verifyJwt(token, SECRET);

    expect(payload).toBeNull();
  });

  it("rejects a token whose iat is far in the future (clock skew > 60s)", async () => {
    const now = Math.floor(Date.now() / 1000);
    const future = now + 3600; // 1h ahead, well past the 60s tolerance
    const token = await signHs256(
      { role: "staff" },
      { sub: "user-skew", iat: future, exp: future + 300 }
    );

    const payload = await verifyJwt(token, SECRET);

    expect(payload).toBeNull();
  });

  it("rejects empty / null / undefined / malformed tokens", async () => {
    expect(await verifyJwt("", SECRET)).toBeNull();
    expect(await verifyJwt(undefined, SECRET)).toBeNull();
    expect(await verifyJwt(null, SECRET)).toBeNull();
    expect(await verifyJwt("not.a.jwt", SECRET)).toBeNull();
  });
});
