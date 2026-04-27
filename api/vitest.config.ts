import { defineConfig } from "vitest/config";

/**
 * Salon OS · API unit-test config (T1)
 *
 * Scope: runs TypeScript unit tests from `api/test/unit/**` using the Node
 * environment. We deliberately avoid the Workers/Miniflare pool here so the
 * default `pnpm --filter api test` stays fast and has zero native deps.
 * Wave 2 agents who need a real Cloudflare Worker runtime should add
 * `@cloudflare/vitest-pool-workers` in a follow-up contract.
 */
export default defineConfig({
  test: {
    include: [
      "test/unit/schema.test.ts",
      "test/unit/health.test.ts",
      "test/unit/lean-*.test.ts"
    ],
    environment: "node",
    globals: false,
    reporters: ["default"],
    passWithNoTests: false,
    testTimeout: 10_000
  }
});
