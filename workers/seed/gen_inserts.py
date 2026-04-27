#!/usr/bin/env python3
"""JSONL → chunked INSERT SQL for D1. Multi-row INSERT for speed."""
import json, re
from pathlib import Path

SRC = Path("/mnt/c/Users/LEONARD/Desktop/salon-system/03-data")
OUT = Path("/home/leonard/salon-workers/seed/sql")
OUT.mkdir(exist_ok=True)

def esc(s):
    if s is None: return "NULL"
    if isinstance(s,(int,float)): return str(s)
    if isinstance(s,(list,dict)): s = json.dumps(s, ensure_ascii=False)
    return "'" + str(s).replace("'", "''") + "'"

def cents(v):
    try: return int(round(float(v or 0) * 100))
    except: return 0

def ints(v):
    try: return int(v or 0)
    except: return 0

def write_chunks(fname_prefix, rows, columns, row_to_values, batch_size=500, file_rows=5000):
    if not rows: return 0
    files_written = 0
    for start in range(0, len(rows), file_rows):
        chunk = rows[start:start+file_rows]
        lines = []
        cols_sql = "(" + ",".join(columns) + ")"
        for bs in range(0, len(chunk), batch_size):
            sub = chunk[bs:bs+batch_size]
            values = ",\n".join(row_to_values(r) for r in sub)
            lines.append(f"INSERT OR IGNORE INTO {fname_prefix} {cols_sql} VALUES\n{values};")
        out = OUT / f"{fname_prefix}_{files_written:04d}.sql"
        out.write_text("\n".join(lines))
        files_written += 1
    return files_written

# === STORES (from store_manage.jsonl) ===
print("stores...")
stores = []
# get basic list from chain_stores_v2 first, then enrich with store_manage if matching
chain_list = [json.loads(l) for l in (SRC/"chain_stores_v2.jsonl").open()]
store_manage = {}
for l in (SRC/"store_manage.jsonl").open():
    m = json.loads(l)
    store_manage[m["storeId"]] = m
# also include store id → brand inferred from name prefix
BRAND_RE = re.compile(r"(callista|dan hana|cleo|style|new gen|bbstudio)", re.I)
for s in chain_list:
    sid = s["id"]
    sm = store_manage.get(sid, {})
    name = s["name"]
    m = BRAND_RE.search(name.lower())
    brand = m.group(1).title() if m else "Other"
    stores.append({
        "id": sid, "name": name, "brand": brand,
        "principal_name": sm.get("principalName"),
        "principal_mobile": sm.get("principalMobile"),
        "enterprise_id": sm.get("enterpriseStoreGroupId"),
        "expire_time": sm.get("expireTime"),
        "raw": sm if sm else s,
    })
def _store_vals(r):
    return f"({esc(r['id'])},{esc(r['name'])},{esc(r['brand'])},{esc(r.get('principal_name'))},{esc(r.get('principal_mobile'))},{esc(r.get('enterprise_id'))},1,{esc(r.get('expire_time'))},{esc(r['raw'])})"
n = write_chunks("stores", stores, ["id","name","brand","principal_name","principal_mobile","enterprise_id","status","expire_time","raw"], _store_vals, batch_size=100, file_rows=100)
print(f"  {len(stores)} → {n} files")

# === MEMBERS (35k) ===
print("members...")
members = [json.loads(l) for l in (SRC/"members_ALL_enterprise.jsonl").open()]
def _member_vals(r):
    return ("(" + ",".join([
        esc(r.get("memberId")),
        esc(r.get("storeId")),
        esc(r.get("storeName")),
        esc(r.get("memberName")),
        esc(r.get("memberMobile")),
        str(ints(r.get("memberGender"))),
        esc(r.get("memberBirthday")),
        str(ints(r.get("memberBirthdayType"))),
        str(cents(r.get("moneyMealBalance"))),
        str(cents(r.get("charge"))),
        esc(r.get("moneyMealNames")),
        esc(r.get("countMealNames")),
        str(ints(r.get("consumeCount"))),
        str(cents(r.get("consumeAmount"))),
        esc(r.get("lastConsumeTime")),
        esc(r.get("labelList")),
        esc(r.get("consultantNames")),
        esc(r.get("craftManNames")),
        str(ints(r.get("integral"))),
        esc(r),
    ]) + ")")
cols = ["id","store_id","store_name","name","mobile","gender","birthday","birthday_type",
        "money_meal_balance_cents","charge_cents","money_meal_names","count_meal_names",
        "consume_count","consume_amount_cents","last_consume_time","label_list",
        "consultant_names","craft_man_names","integral","raw"]
n = write_chunks("members", members, cols, _member_vals, batch_size=500, file_rows=5000)
print(f"  {len(members)} → {n} files")

# === ORDERS (558k, across 12 endpoint jsonl files) ===
print("orders...")
all_orders = []
for f in (SRC/"orders").glob("*.jsonl"):
    if f.stat().st_size == 0: continue
    with f.open() as fh:
        for line in fh:
            try: all_orders.append(json.loads(line))
            except: pass
print(f"  loaded {len(all_orders):,} orders")

def _order_vals(r):
    se = r.get("serviceEmployeeName") or []
    se_str = ",".join(se) if isinstance(se,list) else str(se)
    pm = r.get("paymentMethodDesc") or []
    pm_str = ",".join(pm) if isinstance(pm,list) else str(pm)
    return ("(" + ",".join([
        esc(r.get("id")),
        esc(r.get("orderSn")),
        esc(r.get("_endpoint")),
        esc(r.get("storeId")),
        esc(r.get("storeName")),
        esc(r.get("memberId")),
        esc(r.get("customerName")),
        esc(r.get("customerMobile")),
        str(cents(r.get("paymentAmount"))),
        esc(se_str),
        esc(r.get("operationEmployeeName")),
        esc(r.get("createByEmployeeName")),
        esc(r.get("orderDate")),
        esc(r.get("createTime")),
        str(ints(r.get("status"))),
        esc(r.get("statusDes")),
        esc(r.get("sourceDes")),
        esc(pm_str),
        esc(r.get("paymentItem")),
        esc(r.get("moneyMealCardId")),
        esc(r.get("moneyMealCardName")),
        str(float(r.get("integralOperation") or 0)),
        esc(r.get("extension")),
        esc(r.get("remark")),
        "NULL",  # raw: skip to reduce size (we have it in R2 backup flow)
    ]) + ")")
cols = ["id","order_sn","endpoint","store_id","store_name","member_id","customer_name","customer_mobile",
        "payment_amount_cents","service_employee_name","operation_employee_name","create_by_employee_name",
        "order_date","create_time","status","status_desc","source_desc","payment_methods","payment_items",
        "money_meal_card_id","money_meal_card_name","integral_op","extension","remark","raw"]
n = write_chunks("orders", all_orders, cols, _order_vals, batch_size=200, file_rows=5000)
print(f"  {len(all_orders):,} → {n} files")

# summary
total = sum(1 for _ in OUT.glob("*.sql"))
size_mb = sum(f.stat().st_size for f in OUT.glob("*.sql")) / 1024 / 1024
print(f"\n✅ {total} SQL files, {size_mb:.1f} MB")
