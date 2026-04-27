import { defineConfig } from "vitest/config";
import path from "node:path";

/**
 * Salon OS · web unit-test config (T1)
 *
 * Scope: runs pure TS/TSX unit tests from `web/test/unit/**` in jsdom so React
 * hooks / DOM utilities are available when Wave 2 starts porting component
 * tests. Heavier rendering stacks (React Testing Library, Next router mocks)
 * are deliberately NOT installed yet — add them in the contract that needs
 * them to keep this scaffold boring.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@shared": path.resolve(__dirname, "../shared")
    }
  },
  test: {
    include: ["test/unit/**/*.test.{ts,tsx}"],
    exclude: ["test/e2e/**", "node_modules/**", ".next/**", ".open-next/**"],
    environment: "jsdom",
    globals: false,
    reporters: ["default"],
    passWithNoTests: false,
    testTimeout: 10_000
  }
});
