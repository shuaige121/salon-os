import { defineConfig } from "vitest/config";

/**
 * Salon OS · API unit-test config (T1)
 *
 * Scope: runs every active TypeScript unit test from `api/test/unit/**`.
 * Deprecated pre-lean suites live under `api/test/legacy/**` with a
 * `.legacy.ts` suffix so they cannot be mistaken for current coverage.
 */
export default defineConfig({
  test: {
    include: ["test/unit/**/*.test.ts"],
    environment: "node",
    globals: false,
    reporters: ["default"],
    passWithNoTests: false,
    testTimeout: 10_000
  }
});
