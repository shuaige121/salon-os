#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "$0")" && pwd)"
DATE_PREFIX="${1:-$(date +%F)}"
BUCKET="salon-os-imports"

source ~/.claude/.env
export CLOUDFLARE_API_TOKEN="${CF_WORKER_TOKEN}"
export CLOUDFLARE_ACCOUNT_ID="${CF_ACCOUNT_ID}"

for table in employees customers orders; do
  table_dir="${ROOT_DIR}/out-jsonl/${table}"
  if [[ ! -d "${table_dir}" ]]; then
    continue
  fi

  for file in "${table_dir}"/*.jsonl; do
    [[ -e "${file}" ]] || continue
    chunk="$(basename "${file}")"
    key="raw/pending/${table}/${DATE_PREFIX}_${chunk}"
    echo "upload ${file} -> ${key}"
    pnpm exec wrangler r2 object put "${BUCKET}/${key}" --file "${file}"
  done
done
