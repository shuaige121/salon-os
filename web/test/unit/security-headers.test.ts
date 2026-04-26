// @vitest-environment node
/**
 * Phase 3 P1 #5 · Static verification of the `next.config.ts` headers() block.
 *
 * Dev-server verification with `curl -I` is the gold standard but requires
 * a running Next instance; inside the vitest sandbox we can still prove
 * the config SHAPE is correct (the right headers are declared, the source
 * glob matches every path) via a direct import of the compiled config.
 *
 * This catches the "someone accidentally deleted the headers() block" class
 * of regression, which is the most likely way this P1 could silently
 * regress after shipping.
 */
import { describe, it, expect } from "vitest";
import nextConfig from "../../next.config";

describe("Phase 3 P1 #5 · next.config.ts security headers", () => {
  it("declares a headers() function", () => {
    expect(typeof nextConfig.headers).toBe("function");
  });

  it("applies 5 required security headers to every path", async () => {
    const entries = await nextConfig.headers!();
    expect(Array.isArray(entries)).toBe(true);
    expect(entries.length).toBeGreaterThan(0);
    const block = entries[0];
    if (!block) throw new Error("no headers entry");
    expect(block.source).toBe("/(.*)");
    const keys = block.headers.map((h) => h.key);
    for (const required of [
      "X-Frame-Options",
      "X-Content-Type-Options",
      "Referrer-Policy",
      "Permissions-Policy",
      "Content-Security-Policy"
    ]) {
      expect(keys).toContain(required);
    }
  });

  it("X-Frame-Options is DENY and nosniff is set", async () => {
    const entries = await nextConfig.headers!();
    const block = entries[0];
    if (!block) throw new Error("no headers entry");
    const xfo = block.headers.find((h) => h.key === "X-Frame-Options");
    expect(xfo?.value).toBe("DENY");
    const xcto = block.headers.find((h) => h.key === "X-Content-Type-Options");
    expect(xcto?.value).toBe("nosniff");
  });

  it("CSP includes frame-ancestors 'none' and locks connect-src to self + api", async () => {
    const entries = await nextConfig.headers!();
    const block = entries[0];
    if (!block) throw new Error("no headers entry");
    const csp = block.headers.find((h) => h.key === "Content-Security-Policy")!;
    expect(csp.value).toMatch(/frame-ancestors 'none'/);
    expect(csp.value).toMatch(/default-src 'self'/);
    expect(csp.value).toMatch(/connect-src 'self'.*api\.salonosg\.com/);
    expect(csp.value).toMatch(/base-uri 'self'/);
    expect(csp.value).toMatch(/form-action 'self'/);
  });

  it("Permissions-Policy denies camera + mic + geolocation", async () => {
    const entries = await nextConfig.headers!();
    const block = entries[0];
    if (!block) throw new Error("no headers entry");
    const pp = block.headers.find((h) => h.key === "Permissions-Policy")!;
    expect(pp.value).toMatch(/camera=\(\)/);
    expect(pp.value).toMatch(/microphone=\(\)/);
    expect(pp.value).toMatch(/geolocation=\(\)/);
  });
});
