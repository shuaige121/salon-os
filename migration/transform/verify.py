#!/usr/bin/env python3
"""Verify row counts + spot-check integrity after data load.

Queries sg D1 via CF HTTP API (requires CF_WORKER_TOKEN in env).
"""
import os
import json
import sys
import urllib.request

ACCOUNT = os.environ["CF_ACCOUNT_ID"]
TOKEN = os.environ["CF_WORKER_TOKEN"]
DB = "b1347651-1aa9-433d-9603-031b7f4f351e"
BASE = "https://api.cloudflare.com/client/v4"


def q(sql):
    req = urllib.request.Request(
        f"{BASE}/accounts/{ACCOUNT}/d1/database/{DB}/query",
        data=json.dumps({"sql": sql}).encode("utf-8"),
        headers={"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read())


def row(sql):
    r = q(sql)
    return r["result"][0]["results"]


EXPECTED = {
    "sys_roles": 5,
    "org_entities": 10,
    "org_addresses": 9,
    "org_stores": 16,
    "fin_payment_methods": 29,
    "emp_employees": 317,
    "cst_customers": 35172,
    "txn_orders": 537132,
}

print("== row counts ==")
print(f"{'table':26s} {'expected':>10s} {'actual':>10s} {'status':>8s}")
fail = 0
for tbl, exp in EXPECTED.items():
    got = row(f"SELECT count(*) AS n FROM {tbl}")[0]["n"]
    ok = "✅" if got == exp else "❌"
    if got != exp:
        fail += 1
    print(f"{tbl:26s} {exp:>10,d} {got:>10,d} {ok:>8s}")

print()
print("== FK spot-checks ==")
checks = [
    ("orders with invalid store_id", "SELECT count(*) AS n FROM txn_orders o LEFT JOIN org_stores s ON s.id = o.store_id WHERE s.id IS NULL"),
    ("orders with invalid entity_id", "SELECT count(*) AS n FROM txn_orders o LEFT JOIN org_entities e ON e.id = o.entity_id WHERE e.id IS NULL"),
    ("orders with invalid customer_id", "SELECT count(*) AS n FROM txn_orders o LEFT JOIN cst_customers c ON c.id = o.customer_id WHERE o.customer_id IS NOT NULL AND c.id IS NULL"),
    ("employees with invalid home_store", "SELECT count(*) AS n FROM emp_employees e LEFT JOIN org_stores s ON s.id = e.home_store_id WHERE e.home_store_id IS NOT NULL AND s.id IS NULL"),
]
for desc, sql in checks:
    n = row(sql)[0]["n"]
    ok = "✅" if n == 0 else "⚠"
    print(f"  {ok}  {n:>6,d}  {desc}")

print()
print("== slices ==")
print("-- orders by year")
for r in row("SELECT substr(transaction_at, 1, 4) AS y, count(*) AS n FROM txn_orders GROUP BY y ORDER BY y"):
    print(f"  {r['y']}  {r['n']:>10,d}")
print()
print("-- orders by store (top 10)")
for r in row("SELECT s.display_name, count(*) AS n FROM txn_orders o JOIN org_stores s ON s.id = o.store_id GROUP BY s.display_name ORDER BY n DESC LIMIT 10"):
    print(f"  {r['display_name']:26s} {r['n']:>10,d}")
print()
print("-- orders by kind")
for r in row("SELECT kind, count(*) AS n FROM txn_orders GROUP BY kind ORDER BY n DESC"):
    print(f"  {r['kind']:15s} {r['n']:>10,d}")

if fail:
    print(f"\n{fail} tables below expected — investigate", file=sys.stderr)
    sys.exit(1)
