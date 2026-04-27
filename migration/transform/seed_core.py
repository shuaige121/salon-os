#!/usr/bin/env python3
"""Seed core static tables: entities, addresses, stores, payment_methods, card_types.

Output: migration/transform/out/00_seed_core.sql
Apply:  wrangler d1 execute sg --remote --file=migration/transform/out/00_seed_core.sql
"""
import json
from pathlib import Path
from mappings import ENTITIES, ADDRESSES, STORES, sql_literal as lit

DATA_DIR = Path("/mnt/c/Users/LEONARD/Desktop/salon-system/03-data")
OUT = Path(__file__).parent / "out" / "00_seed_core.sql"
OUT.parent.mkdir(exist_ok=True)

lines = ["-- salon-os seed · core static tables · 2026-04-23", "PRAGMA foreign_keys = ON;", ""]

# ─── org_entities ───────────────────────────────────────────────────────
# S1a v1.2: placeholder entities (ent_*_archived) carry empty brand/FB/WA.
# Real entities default to NULL for those columns — Joe fills later when
# the Meta Business integration goes live.
lines.append("-- org_entities")
lines.append("DELETE FROM org_entities;")
for eid, uen, name, etype, status in ENTITIES:
    if eid.endswith("_archived"):
        # Placeholder entity — mirror display brand, leave FB/WA empty string
        brand = {
            "ent_callista_spa_archived":   "Callista@Spa",
            "ent_callistabeauty_archived": "callistabeauty",
        }.get(eid, "")
        lines.append(
            f"INSERT INTO org_entities (id, uen, legal_name, entity_type, gst_registered, status, "
            f"brand_name, fb_page_id, wa_phone_id) VALUES ("
            f"{lit(eid)}, {lit(uen)}, {lit(name)}, {lit(etype)}, 0, {lit(status)}, "
            f"{lit(brand)}, '', '');"
        )
    else:
        lines.append(
            f"INSERT INTO org_entities (id, uen, legal_name, entity_type, status) "
            f"VALUES ({lit(eid)}, {lit(uen)}, {lit(name)}, {lit(etype)}, {lit(status)});"
        )
lines.append("")

# ─── org_addresses ──────────────────────────────────────────────────────
lines.append("-- org_addresses")
lines.append("DELETE FROM org_addresses;")
for aid, label, blk, postal, region in ADDRESSES:
    lines.append(
        f"INSERT INTO org_addresses (id, label, blk_unit, postal_code, region) "
        f"VALUES ({lit(aid)}, {lit(label)}, {lit(blk)}, {lit(postal)}, {lit(region)});"
    )
lines.append("")

# ─── org_stores ─────────────────────────────────────────────────────────
lines.append("-- org_stores")
lines.append("DELETE FROM org_stores;")
for row in STORES:
    sid, ent, addr, disp, brand, cat, status, phone, closed_at, nr = row
    lines.append(
        f"INSERT INTO org_stores (id, legacy_id, entity_id, address_id, display_name, brand_name, "
        f"service_category, phone_e164, status, closed_at, needs_review) VALUES ("
        f"{lit(sid)}, {lit(sid)}, {lit(ent)}, {lit(addr)}, {lit(disp)}, {lit(brand)}, "
        f"{lit(cat)}, {lit(phone)}, {lit(status)}, {lit(closed_at)}, {lit(nr)});"
    )
lines.append("")

# ─── fin_payment_methods (derive from payment_methods.jsonl + orders) ──
lines.append("-- fin_payment_methods")
pm_f = DATA_DIR / "payment_methods.jsonl"
pm_seen = set()
if pm_f.exists() and pm_f.stat().st_size > 0:
    for line in open(pm_f):
        if not line.strip():
            continue
        d = json.loads(line)
        # payload shape unknown; try common keys
        for pm in (d if isinstance(d, list) else [d]):
            nm = (pm.get("name") or pm.get("paymentMethodName") or pm.get("methodName") or "").strip()
            if not nm:
                continue
            pm_seen.add(nm)

# If payment_methods.jsonl is empty (4B stub), fall back to distinct methods in consume.jsonl
if not pm_seen:
    consume = DATA_DIR / "orders" / "consume.jsonl"
    if consume.exists():
        for line in open(consume):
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
                for nm in raw:
                    if isinstance(nm, str) and nm.strip():
                        pm_seen.add(nm.strip())
            elif isinstance(raw, str):
                pm_seen.add(raw.strip())

# canonical buckets
def method_type(name: str) -> str:
    n = name.lower()
    if "卡金" in name or "储值" in name or "balance" in n or "card" in n and "credit" not in n:
        return "balance"
    if "现金" in name or "cash" in n:
        return "cash"
    if "paynow" in n:
        return "paynow"
    if "ezlink" in n or "ez-link" in n:
        return "ezlink"
    if "nets" in n:
        return "nets"
    if "wechat" in n or "微信" in name:
        return "wechat"
    if "alipay" in n or "支付宝" in name:
        return "alipay"
    if "visa" in n or "master" in n or "credit" in n:
        return "card"
    return "other"

lines.append("DELETE FROM fin_payment_methods;")
for i, name in enumerate(sorted(pm_seen), 1):
    pmid = f"pm_{i:04d}"
    mt = method_type(name)
    lines.append(
        f"INSERT INTO fin_payment_methods (id, legacy_id, method_type, display_name) "
        f"VALUES ({lit(pmid)}, {lit(name)}, {lit(mt)}, {lit(name)});"
    )
lines.append("")

OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
print(f"Wrote {OUT} · {len(ENTITIES)} entities · {len(ADDRESSES)} addresses · {len(STORES)} stores · {len(pm_seen)} payment methods")
