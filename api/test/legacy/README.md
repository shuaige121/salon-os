This directory archives unit tests for the pre-lean API.

Active tests live in `api/test/unit` and are all matched by
`api/vitest.config.ts`. Legacy files use the `.legacy.ts` suffix so `pnpm -C api
test` cannot silently skip broken `.test.ts` suites in the active test tree.
