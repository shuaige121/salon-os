// HS256 JWT sign/verify using Workers-native SubtleCrypto. No dependencies.

const ENC = new TextEncoder();

export type JwtPayload = {
  sub: string; // userId
  role: string;
  /**
   * Canonical lean API role. `role` is kept as the web-facing alias
   * (`boss` / `finance` / `manager` / `staff`), while this preserves
   * distinctions such as `area_manager` vs `store_manager`.
   */
  lean_role?: string;
  name: string;
  login_name: string;
  /**
   * C8-B scope extension — primary store assignment of the user.
   * `null` when the user has global (boss/finance) roles with no single
   * store, or for customer-class tokens. `string` for managers / staff.
   */
  storeId: string | null;
  /**
   * Full store scope for multi-store users. `storeId` remains the primary
   * store for older web callers, but API authorization must read this list.
   */
  storeIds?: string[];
  /**
   * All entity ids the user may read. Finance sees ~10, manager sees 1.
   * Empty array for roles with no entity-scoped data (e.g. customer).
   */
  entityIds: string[];
  /**
   * C8-D — token purpose marker. When `'password-change'` the JWT is a
   * short-lived (5 min) temporary session issued after a successful
   * first-login password verify but BEFORE the user has chosen a real
   * password. The middleware + rbac layer treat this as "read-only for
   * /auth/password/change + /auth/logout only" — any other authenticated
   * route rejects with 403.  Omitted on normal full-session tokens.
   */
  purpose?: "password-change";
  /**
   * Monotonic server-side user session version. Password changes, password
   * resets, and status changes bump this value so old JWTs stop working
   * before their exp.
   */
  sessionVersion?: number;
  iat: number;
  exp: number;
};

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    ENC.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

function b64urlBytes(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function b64urlStr(s: string): string {
  return b64urlBytes(ENC.encode(s));
}

function b64urlDecode(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? 0 : 4 - (s.length % 4);
  const normal = s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(pad);
  const bin = atob(normal);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function signJwt(payload: JwtPayload, secret: string): Promise<string> {
  const header = b64urlStr(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64urlStr(JSON.stringify(payload));
  const msg = `${header}.${body}`;
  const key = await hmacKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, ENC.encode(msg));
  return `${msg}.${b64urlBytes(new Uint8Array(sig))}`;
}

export async function verifyJwt(token: string, secret: string): Promise<JwtPayload | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const h = parts[0]!;
  const b = parts[1]!;
  const s = parts[2]!;
  const key = await hmacKey(secret);
  const sig = b64urlDecode(s);
  const ok = await crypto.subtle.verify("HMAC", key, sig, ENC.encode(`${h}.${b}`));
  if (!ok) return null;
  try {
    const payload = JSON.parse(new TextDecoder().decode(b64urlDecode(b))) as JwtPayload;
    if (typeof payload.exp !== "number" || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}
