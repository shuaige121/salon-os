#!/usr/bin/env bash
# Apply all 30_orders_*.sql chunks to sg D1 via wrangler.
set -euo pipefail
cd "$(dirname "$0")/../../api"

source ~/.claude/.env 2>/dev/null || true
export CLOUDFLARE_API_TOKEN="${CF_WORKER_TOKEN:?CF_WORKER_TOKEN not set}"
export CLOUDFLARE_ACCOUNT_ID="${CF_ACCOUNT_ID:?CF_ACCOUNT_ID not set}"

OUT="../migration/transform/out"
LOG="../migration/transform/apply.log"
: > "$LOG"

files=("$OUT"/30_orders_*.sql)
total=${#files[@]}
echo "applying $total order chunks..."
t_start=$(date +%s)
ok=0
fail=0

for i in "${!files[@]}"; do
  f="${files[$i]}"
  n=$(basename "$f")
  printf "[%3d/%d] %s ... " "$((i+1))" "$total" "$n" | tee -a "$LOG"
  if pnpm exec wrangler d1 execute sg --remote --file="$f" >/dev/null 2>>"$LOG"; then
    echo "ok" | tee -a "$LOG"
    ok=$((ok+1))
  else
    echo "FAIL" | tee -a "$LOG"
    fail=$((fail+1))
  fi
done

t_end=$(date +%s)
elapsed=$((t_end - t_start))
echo "done · ok=$ok fail=$fail · ${elapsed}s" | tee -a "$LOG"
