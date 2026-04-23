#!/usr/bin/env python3
"""Apply SQL chunk files to sg D1 via direct HTTP API (faster than wrangler)."""
import os
import sys
import time
import json
import glob
import urllib.request
import urllib.error
from pathlib import Path

ACCOUNT = os.environ["CF_ACCOUNT_ID"]
TOKEN = os.environ["CF_WORKER_TOKEN"]
DB = "b1347651-1aa9-433d-9603-031b7f4f351e"
BASE = "https://api.cloudflare.com/client/v4"

OUT = Path(__file__).parent / "out"
pattern = sys.argv[1] if len(sys.argv) > 1 else "30_orders_*.sql"
files = sorted(OUT.glob(pattern))
total = len(files)
if total == 0:
    print(f"No files matching {pattern}", file=sys.stderr)
    sys.exit(1)

print(f"Applying {total} files matching {pattern} to sg D1...")

t_start = time.time()
ok = 0
fail = 0

for i, f in enumerate(files, 1):
    sql = f.read_text(encoding="utf-8")
    # strip comment-only lines to shrink payload
    lines = [ln for ln in sql.splitlines() if not ln.startswith("--")]
    payload = json.dumps({"sql": "\n".join(lines)}).encode("utf-8")
    req = urllib.request.Request(
        f"{BASE}/accounts/{ACCOUNT}/d1/database/{DB}/query",
        data=payload,
        headers={"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"},
        method="POST",
    )
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            body = json.loads(r.read())
        if body.get("success"):
            dur = time.time() - t0
            elapsed = time.time() - t_start
            eta = elapsed / i * (total - i)
            print(f"[{i:3d}/{total}] {f.name}  {dur:.1f}s  · elapsed {elapsed:.0f}s · eta {eta:.0f}s", flush=True)
            ok += 1
        else:
            errs = body.get("errors", [])
            print(f"[{i:3d}/{total}] {f.name}  FAIL  {errs[:1]}", file=sys.stderr)
            fail += 1
    except urllib.error.HTTPError as e:
        print(f"[{i:3d}/{total}] {f.name}  HTTP {e.code}  {e.read()[:200]!r}", file=sys.stderr)
        fail += 1
    except Exception as e:
        print(f"[{i:3d}/{total}] {f.name}  EX  {e}", file=sys.stderr)
        fail += 1

elapsed = time.time() - t_start
print(f"\ndone · ok={ok} fail={fail} · {elapsed:.0f}s ({elapsed / max(total,1):.1f}s/file)")
