#!/usr/bin/env bash
# Apply remaining 30_orders_*.sql chunks via 4 parallel wrangler workers.
# Usage: bash apply_parallel.sh <start> <end>  e.g. 13 108
set -euo pipefail
cd "$(dirname "$0")/../../api"
source ~/.claude/.env 2>/dev/null || true
export CLOUDFLARE_API_TOKEN="${CF_WORKER_TOKEN:?}"
export CLOUDFLARE_ACCOUNT_ID="${CF_ACCOUNT_ID:?}"

OUT="../migration/transform/out"
LOG_DIR="../migration/transform/parallel_logs"
mkdir -p "$LOG_DIR"

start=${1:-13}
end=${2:-108}
workers=4

worker() {
  local wid=$1
  local log="$LOG_DIR/worker_$wid.log"
  : > "$log"
  for i in $(seq "$start" "$end"); do
    if (( i % workers != wid )); then continue; fi
    fn=$(printf "30_orders_%02d.sql" "$i")
    f="$OUT/$fn"
    [[ ! -f "$f" ]] && continue
    t0=$(date +%s)
    if pnpm exec wrangler d1 execute sg --remote --file="$f" >>"$log" 2>&1; then
      t1=$(date +%s)
      echo "w$wid [$fn] ok in $((t1-t0))s" | tee -a "$log"
    else
      echo "w$wid [$fn] FAIL" | tee -a "$log"
    fi
  done
}

for wid in $(seq 0 $((workers-1))); do
  worker "$wid" &
done
wait
echo "all workers done"
