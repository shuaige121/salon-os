#!/usr/bin/env bash
set -euo pipefail

# Applies the Lean Salon OS schema to the remote Cloudflare D1 database.
#
# Requirements:
#   - Run from repo root or api/ directory.
#   - Wrangler must be authenticated, or CLOUDFLARE_API_TOKEN must be set.
#   - This migration is non-destructive: it only uses CREATE TABLE IF NOT EXISTS
#     and INSERT OR IGNORE seed rows.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
API_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

cd "$API_DIR"

pnpm exec wrangler d1 execute sg --remote --file="$SCRIPT_DIR/schema.sql"
pnpm exec wrangler d1 execute sg --remote --file="$SCRIPT_DIR/seed.lean.sql"
pnpm exec wrangler d1 execute sg --remote --command="SELECT COUNT(*) AS table_count FROM sqlite_master WHERE type='table';"
pnpm exec wrangler d1 execute sg --remote --command="SELECT id, login_name, status FROM users ORDER BY created_at LIMIT 5;"
