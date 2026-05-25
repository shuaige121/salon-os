This directory holds the pre-lean API implementation for historical reference.

The active Worker entrypoint is `api/src/index.ts`, which mounts only
`api/src/lean/routes.ts` plus MRRJ sync support. Files under `src/legacy` are
excluded from `api/tsconfig.json` and must not be imported by production code.
