#!/usr/bin/env python3
"""Seed employees + customers + orders from mrrj dumps.

Input:  /mnt/c/Users/LEONARD/Desktop/salon-system/03-data/
Output: migration/transform/out/1X_*.sql  (chunked ≤ 40k statements/file for D1)
Apply:  ../run.sh  (wrangler d1 execute sg --remote --file=... each)
"""
import json
import re
import hashlib
from pathlib import Path
from mappings import STORES, sql_literal as lit

DATA = Path("/mnt/c/Users/LEONARD/Desktop/salon-system/03-data")
OUT = Path(__file__).parent / "out"
OUT.mkdir(exist_ok=True)

# mrrj storeId → org_stores.id (identity mapping, since we keep mrrj ids verbatim)
VALID_STORE_IDS = {row[0] for row in STORES}

# ─── helpers ────────────────────────────────────────────────────────────
def normalize_name(raw):
    if raw is None:
        return ""
    s = str(raw).strip().strip("[]'\"").strip()
    s = re.sub(r"\s+", " ", s)
    return s


def phone_to_e164(raw, cc="65"):
    if raw is None:
        return None
    s = re.sub(r"[^0-9+]", "", str(raw))
    if not s:
        return None
    if s.startswith("+"):
        return s
    if s.startswith(cc) and len(s) >= 10:
        return "+" + s
    if len(s) == 8:  # typical SG mobile
        return "+" + cc + s
    return "+" + s if not s.startswith("+") else s


def sha256_hex(s):
    return hashlib.sha256(str(s).encode("utf-8")).hexdigest() if s else None


def iso_utc_from_mrrj(raw):
    """mrrj uses 'YYYY-MM-DD HH:MM:SS' in SGT. Convert to UTC ISO-8601."""
    if not raw:
        return None
    s = str(raw)
    if "T" in s:
        return s.replace("+08:00", "Z").split(".")[0] + "Z" if "+08:00" in s else s
    # 'YYYY-MM-DD HH:MM:SS' SGT → subtract 8h for UTC
    try:
        from datetime import datetime, timedelta
        dt = datetime.strptime(s, "%Y-%m-%d %H:%M:%S") - timedelta(hours=8)
        return dt.strftime("%Y-%m-%dT%H:%M:%SZ")
    except Exception:
        return s


def chunked_writer(prefix, chunk_size=40000):
    """Yields (write_func, close_func). Rolls file every chunk_size INSERTs."""
    state = {"idx": 0, "count": 0, "f": None}

    def _open():
        state["idx"] += 1
        path = OUT / f"{prefix}_{state['idx']:02d}.sql"
        state["f"] = open(path, "w", encoding="utf-8")
        state["f"].write(f"-- {prefix} chunk {state['idx']}\n")
        state["count"] = 0

    def write(sql):
        if state["f"] is None:
            _open()
        state["f"].write(sql + "\n")
        state["count"] += 1
        if state["count"] >= chunk_size:
            state["f"].close()
            state["f"] = None

    def close():
        if state["f"] is not None:
            state["f"].close()
            state["f"] = None

    return write, close


# ════════════════════════════════════════════════════════════════════════
# 1. emp_employees
#    Source: employees_new-gen101.jsonl (40 rows, one store) + names extracted from orders.
# ════════════════════════════════════════════════════════════════════════
print("== employees ==")

emp_by_id = {}            # id → dict
name_to_id = {}           # normalized name → id (for FK resolution by orders later)

# (a) master file — 40 records with real IDs
for line in open(DATA / "employees_new-gen101.jsonl"):
    if not line.strip():
        continue
    d = json.loads(line)
    eid = str(d["id"])
    nm = d.get("name") or ""
    norm = normalize_name(nm).lower()
    emp_by_id[eid] = {
        "id": eid,
        "legacy_id": eid,
        "legacy_name_raw": nm,
        "display_name": normalize_name(nm),
        "name_normalized": norm,
        "phone_e164": phone_to_e164(d.get("mobile") or d.get("loginMobile")),
        "post": d.get("postName"),
        "nationality": None,
        "home_store_id": str(d.get("storeId")) if d.get("storeId") else None,
        "hire_date": (d.get("hireDate") or "").split("T")[0] or None,
        "status": "active" if d.get("status") == 1 else "resigned",
        "has_login": 0,
        "needs_review": 0,
    }
    if norm:
        name_to_id.setdefault(norm, eid)

# (b) Scan orders — find additional distinct employee names; create ghost records for them.
order_files = ["consume", "topup", "open_card", "package_sale"]
ghost_names = {}  # normalized → {display, first_seen_store, count}

for f in order_files:
    p = DATA / "orders" / f"{f}.jsonl"
    if not p.exists():
        continue
    for line in open(p):
        if not line.strip():
            continue
        try:
            d = json.loads(line)
        except Exception:
            continue
        sid = str(d.get("storeId", ""))
        for fld in ("operationEmployeeName", "createByEmployeeName", "serviceEmployeeName"):
            raw = d.get(fld)
            if not raw:
                continue
            values = raw if isinstance(raw, list) else re.split(r"[,，]", str(raw))
            for nm in values:
                nm = normalize_name(nm)
                if not nm:
                    continue
                norm = nm.lower()
                if norm in name_to_id:
                    continue  # already in master
                if norm in ghost_names:
                    ghost_names[norm]["count"] += 1
                else:
                    ghost_names[norm] = {"display": nm, "store_id": sid, "count": 1}

# Generate ghost IDs (deterministic from normalized name for stability)
for norm, info in ghost_names.items():
    # skip placeholder names — they become NULL FK on orders
    if norm in {"店长", "1", "0", "admin"} or norm.isdigit():
        continue
    eid = "emp_ghost_" + hashlib.sha1(norm.encode("utf-8")).hexdigest()[:16]
    if eid in emp_by_id:
        continue
    emp_by_id[eid] = {
        "id": eid,
        "legacy_id": None,
        "legacy_name_raw": info["display"],
        "display_name": info["display"],
        "name_normalized": norm,
        "phone_e164": None,
        "post": None,
        "nationality": None,
        "home_store_id": info["store_id"] if info["store_id"] in VALID_STORE_IDS else None,
        "hire_date": None,
        "status": "archived",  # historical; likely resigned or sub-brand label
        "has_login": 0,
        "needs_review": 1,
    }
    name_to_id[norm] = eid

write_e, close_e = chunked_writer("10_employees")
for e in emp_by_id.values():
    cols = "id, legacy_id, legacy_name_raw, display_name, name_normalized, phone_e164, post, nationality, home_store_id, hire_date, status, has_login, needs_review"
    vals = ", ".join(lit(e[k]) for k in ["id", "legacy_id", "legacy_name_raw", "display_name", "name_normalized", "phone_e164", "post", "nationality", "home_store_id", "hire_date", "status", "has_login", "needs_review"])
    write_e(f"INSERT OR REPLACE INTO emp_employees ({cols}) VALUES ({vals});")
close_e()
print(f"   wrote {len(emp_by_id)} employees ({len([x for x in emp_by_id.values() if x['status']=='archived'])} ghost/archived)")

# ════════════════════════════════════════════════════════════════════════
# 2. cst_customers
#    Source: members_ALL_enterprise.jsonl (35,181 rows)
# ════════════════════════════════════════════════════════════════════════
print("== customers ==")
write_c, close_c = chunked_writer("20_customers")
n_cust = 0
for line in open(DATA / "members_ALL_enterprise.jsonl"):
    if not line.strip():
        continue
    d = json.loads(line)
    cid = str(d["memberId"])
    name = normalize_name(d.get("memberName"))
    phone = phone_to_e164(d.get("memberMobile"))
    home = str(d.get("storeId")) if d.get("storeId") and str(d.get("storeId")) in VALID_STORE_IDS else None
    gender = {1: "M", 2: "F"}.get(d.get("memberGender"), None)
    bday = d.get("memberBirthday")
    if bday and "T" in str(bday):
        bday = str(bday).split("T")[0]
    last_visit = iso_utc_from_mrrj(d.get("lastConsumeTime"))
    cols = "id, legacy_id, full_name, phone_e164, phone_hash, gender, birthday, home_store_id, last_visit_at, consume_count, status, needs_review"
    vals = ", ".join([
        lit(cid), lit(cid), lit(name), lit(phone), lit(sha256_hex(phone)),
        lit(gender), lit(bday), lit(home), lit(last_visit),
        lit(d.get("consumeCount", 0)), lit("active"), lit(0),
    ])
    write_c(f"INSERT OR REPLACE INTO cst_customers ({cols}) VALUES ({vals});")
    n_cust += 1
close_c()
print(f"   wrote {n_cust} customers")

# ════════════════════════════════════════════════════════════════════════
# 3. txn_orders
#    Source: orders/{consume,topup,open_card,package_sale}.jsonl
# ════════════════════════════════════════════════════════════════════════
print("== orders ==")

# Load payment_method name → id (from seed_core applied earlier — rebuild from same source)
pm_name_to_id = {}
pm_seen = set()
for line in open(DATA / "orders" / "consume.jsonl"):
    if not line.strip():
        continue
    try:
        d = json.loads(line)
    except Exception:
        continue
    raw = d.get("paymentMethodDesc")
    if not raw:
        continue
    if isinstance(raw, list):
        for n in raw:
            if isinstance(n, str):
                pm_seen.add(n.strip())
    elif isinstance(raw, str):
        pm_seen.add(raw.strip())
for i, name in enumerate(sorted(pm_seen), 1):
    pm_name_to_id[name] = f"pm_{i:04d}"

# entity_id lookup: store_id → entity_id (from STORES)
store_to_entity = {row[0]: row[1] for row in STORES}

KIND_MAP = {"consume": "consume", "topup": "topup", "open_card": "open_card", "package_sale": "package_sale"}

# ─── multi-row INSERT VALUES · batched for fast D1 /query load ──────────
ROWS_PER_STATEMENT = 80           # one INSERT statement groups this many rows (D1 caps statement size)
FILES_ROWS = 1600                 # one file holds this many rows total (20 statements per file)
ORDER_COLS = "id, legacy_id, order_sn, entity_id, store_id, customer_id, cashier_id, operator_id, legacy_operator_name, stylist_ids_json, kind, transaction_at, gross_cents, net_cents, is_refund, payment_method_id, source, remarks"

n_orders = 0
n_refund = 0
n_skipped_no_store = 0
batch = []            # list of tuple-strings to flush
file_idx = 0
cur_f = None
rows_in_file = 0


def flush_batch():
    global cur_f, rows_in_file, file_idx
    if not batch:
        return
    if cur_f is None:
        file_idx += 1
        cur_f = open(OUT / f"30_orders_{file_idx:03d}.sql", "w", encoding="utf-8")
        rows_in_file = 0
    cur_f.write(f"INSERT OR REPLACE INTO txn_orders ({ORDER_COLS}) VALUES\n")
    cur_f.write(",\n".join(batch))
    cur_f.write(";\n")
    rows_in_file += len(batch)
    batch.clear()


def maybe_rotate_file():
    global cur_f, rows_in_file
    if cur_f is not None and rows_in_file >= FILES_ROWS:
        cur_f.close()
        cur_f = None
        rows_in_file = 0


for endpoint in order_files:
    p = DATA / "orders" / f"{endpoint}.jsonl"
    if not p.exists():
        continue
    for line in open(p):
        if not line.strip():
            continue
        try:
            d = json.loads(line)
        except Exception:
            continue
        sid = str(d.get("storeId", ""))
        if sid not in VALID_STORE_IDS:
            n_skipped_no_store += 1
            continue
        entity_id = store_to_entity.get(sid)
        if entity_id is None:
            continue
        oid = str(d.get("id"))
        order_sn = d.get("orderSn")
        cust = str(d.get("memberId")) if d.get("memberId") else None
        amt = d.get("paymentAmount") or 0.0
        gross_cents = int(round(float(amt) * 100))
        is_refund = 1 if gross_cents < 0 else 0
        if is_refund:
            n_refund += 1

        op_norm = normalize_name(d.get("operationEmployeeName") or "").lower()
        op_id = name_to_id.get(op_norm) if op_norm and op_norm not in {"店长", "1", "0"} else None
        cashier_norm = normalize_name(d.get("createByEmployeeName") or "").lower()
        cashier_id = name_to_id.get(cashier_norm) if cashier_norm and cashier_norm not in {"店长", "1", "0"} else None

        stylists = []
        sv = d.get("serviceEmployeeName")
        if sv:
            for nm in (sv if isinstance(sv, list) else [sv]):
                n = normalize_name(nm).lower()
                if n and n not in {"店长", "1", "0"} and n in name_to_id:
                    stylists.append(name_to_id[n])
        stylist_json = json.dumps(stylists, ensure_ascii=False) if stylists else None

        pm_raw = d.get("paymentMethodDesc")
        pm_first = None
        if isinstance(pm_raw, list) and pm_raw:
            pm_first = pm_raw[0]
        elif isinstance(pm_raw, str):
            pm_first = pm_raw
        pm_id = pm_name_to_id.get(pm_first.strip()) if pm_first else None

        txn_at = iso_utc_from_mrrj(d.get("createTime") or d.get("orderDate"))
        legacy_op_name = d.get("operationEmployeeName") or d.get("createByEmployeeName") or None

        vals = ", ".join([
            lit(oid), lit(oid), lit(order_sn), lit(entity_id), lit(sid), lit(cust),
            lit(cashier_id), lit(op_id), lit(legacy_op_name), lit(stylist_json),
            lit(KIND_MAP.get(endpoint, endpoint)),
            lit(txn_at), lit(gross_cents), lit(gross_cents),
            lit(is_refund), lit(pm_id), lit("mrrj"),
            lit((d.get("remark") or "")[:200] if d.get("remark") else None),
        ])
        batch.append(f"  ({vals})")
        n_orders += 1

        if len(batch) >= ROWS_PER_STATEMENT:
            flush_batch()
            maybe_rotate_file()
        if n_orders % 50000 == 0:
            print(f"   ... {n_orders:,}")

flush_batch()
if cur_f is not None:
    cur_f.close()

print(f"   wrote {n_orders:,} orders · {n_refund:,} refunds · skipped {n_skipped_no_store:,} (store not in map)")

# ════════════════════════════════════════════════════════════════════════
# Summary report
# ════════════════════════════════════════════════════════════════════════
print()
print("== summary ==")
files = sorted(OUT.glob("*.sql"))
total_bytes = sum(f.stat().st_size for f in files)
print(f"   {len(files)} SQL files · {total_bytes / 1024 / 1024:.1f} MB")
for f in files:
    print(f"     {f.name}  {f.stat().st_size:>10,d} B")
