# Merged Sources

Last updated: 2026-04-27

This repo is now the canonical Salon OS workspace. The older Salon-related local folders were copied in without deleting the originals.

## Source Map

| Source | New location | Notes |
|---|---|---|
| `/home/leonard/salon-workers` | `workers/` | Cloudflare scraper/API/seed workspace for mrrj data pipeline. |
| `/home/leonard/projects/salon-os-plans/contracts` | `contracts/` | Agent contracts C2-C13, CF0-CF1, E1, S1. |
| `/home/leonard/projects/salon-os-plans` | `docs/planning/` | Status, overview, TODO, audit notes. Contracts are excluded here to avoid duplication. |
| `/home/leonard/salon-os-lite` | `docs/lite/` | Lightweight API/design/UI specs and map. |
| `/home/leonard/salon-os-v1_2-schema-v1_2.patch` | `migration/patches/schema-v1_2.patch` | Historical schema v1.2 patch copy. |

## Excluded From Workers Copy

- `.git/`
- `.wrangler/`
- `node_modules/`
- `dist/`
- `seed/sql/`
- Python `__pycache__/`

The excluded `seed/sql/` folder was about 1.1 GB and contains generated SQL chunks. Regenerate or copy it manually only when needed for a one-off data load.

## Running The Merged Workers Workspace

The workers code keeps its own nested pnpm workspace under `workers/`:

```bash
pnpm -C workers install
pnpm -C workers typecheck
pnpm -C workers deploy:scraper
pnpm -C workers deploy:api
```

The root workspace remains focused on the main `api`, `web`, and `shared` packages.
