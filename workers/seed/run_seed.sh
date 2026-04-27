#!/usr/bin/env bash
set -euo pipefail

ROOT="/home/leonard/salon-workers"
SQL_DIR="${ROOT}/seed/sql"

cd "${ROOT}/seed"

echo "running migration ../scraper/migrations/0001_init.sql"
wrangler d1 execute salon --remote --file=../scraper/migrations/0001_init.sql

for file in "${SQL_DIR}"/*.sql; do
  [ -e "${file}" ] || { echo "no SQL files found in ${SQL_DIR}" >&2; exit 1; }
  echo "running seed ${file}"
  wrangler d1 execute salon --remote --file="${file}"
done
