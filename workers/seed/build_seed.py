#!/usr/bin/env python3
import glob
import json
import os
import sys
from decimal import Decimal, ROUND_HALF_UP, InvalidOperation
from pathlib import Path


DATA_DIR = Path("/mnt/c/Users/LEONARD/Desktop/salon-system/03-data")
OUT_DIR = Path("/home/leonard/salon-workers/seed/sql")
ENTERPRISE_ID = "1732148729885134848"
ENTERPRISE_NAME = "new gen101-Enterprise"
MAX_ROWS_PER_FILE = 50_000
NOW = "2026-04-22T00:00:00+08:00"


SOURCES = [
    DATA_DIR / "members_ALL_enterprise.jsonl",
    DATA_DIR / "stores_chain.jsonl",
    DATA_DIR / "store_manage.jsonl",
    DATA_DIR / "employees_new-gen101.jsonl",
    DATA_DIR / "chain_money_meal.jsonl",
    DATA_DIR / "payment_methods.jsonl",
    DATA_DIR / "inventory_categories.jsonl",
]


ENTERPRISE_COLUMNS = [
    "id", "name", "legal_name", "uen", "default_currency", "gst_registered",
    "status", "created_at", "updated_at", "deleted_at",
]
STORE_COLUMNS = [
    "id", "enterprise_id", "name", "brand_name", "legacy_store_id",
    "address_line1", "address_line2", "postal_code", "phone_e164", "timezone",
    "status", "opened_at", "closed_at", "created_at", "updated_at", "deleted_at",
]
MEMBER_COLUMNS = [
    "id", "enterprise_id", "store_id", "legacy_member_id", "full_name",
    "search_code", "gender", "phone_e164", "nric_fin", "birthday",
    "birthday_calendar", "preferred_language", "joined_at", "last_visit_at",
    "consume_count", "source_channel", "status", "created_at", "updated_at", "deleted_at",
]
EMPLOYEE_COLUMNS = [
    "id", "enterprise_id", "store_id", "employee_no", "full_name", "display_name",
    "gender", "phone_e164", "login_name", "login_phone_e164", "nric_fin",
    "department_id", "role_id", "employee_type", "hire_date", "termination_date",
    "allow_login", "status", "legacy_employee_ref", "created_at", "updated_at", "deleted_at",
]
CARD_TYPE_COLUMNS = [
    "id", "enterprise_id", "store_id", "name", "opening_amount", "gift_amount",
    "service_discount_pct", "product_discount_pct", "status", "created_at", "updated_at", "deleted_at",
]
PAYMENT_METHOD_COLUMNS = [
    "id", "enterprise_id", "store_id", "method_type", "display_name",
    "fee_pct", "fixed_fee", "status", "created_at", "updated_at", "deleted_at",
]
PRODUCT_CATEGORY_COLUMNS = [
    "id", "enterprise_id", "store_id", "name", "parent_category_id",
    "legacy_category_id", "status", "created_at", "updated_at", "deleted_at",
]
PRODUCT_COLUMNS = [
    "id", "enterprise_id", "store_id", "name", "category", "sku",
    "list_price", "status", "created_at", "updated_at", "deleted_at",
]
TRANSACTION_COLUMNS = [
    "id", "enterprise_id", "store_id", "transaction_no", "manual_no",
    "transaction_type", "status", "member_id", "member_card_id",
    "cashier_employee_id", "settled_by_employee_id", "transaction_at",
    "gross_amount", "discount_amount", "net_amount", "gst_amount",
    "paid_balance_used", "gift_balance_used", "points_delta", "legacy_source",
    "source_payload", "remarks", "created_at", "updated_at", "deleted_at",
]


def log(message):
    print(message, file=sys.stderr, flush=True)


def require_sources():
    missing = [str(p) for p in SOURCES if not p.is_file() or not os.access(p, os.R_OK)]
    orders_dir = DATA_DIR / "orders"
    if not orders_dir.is_dir() or not os.access(orders_dir, os.R_OK):
        missing.append(str(orders_dir))
    order_files = sorted(orders_dir.glob("*.jsonl")) if orders_dir.is_dir() else []
    if len(order_files) != 12:
        missing.append(f"{orders_dir}/*.jsonl expected 12 files, found {len(order_files)}")
    for p in order_files:
        if not os.access(p, os.R_OK):
            missing.append(str(p))
    if missing:
        raise SystemExit("Missing or unreadable source path(s):\n" + "\n".join(missing))
    return order_files


def iter_jsonl(path):
    count = 0
    with path.open("r", encoding="utf-8") as fh:
        for line_no, line in enumerate(fh, 1):
            line = line.strip()
            if not line:
                continue
            try:
                yield json.loads(line)
                count += 1
            except json.JSONDecodeError as exc:
                raise SystemExit(f"{path}:{line_no}: invalid JSON: {exc}") from exc
    log(f"read {count} rows from {path}")


def count_jsonl(path):
    with path.open("r", encoding="utf-8") as fh:
        return sum(1 for line in fh if line.strip())


def cents(value):
    if value is None or value == "":
        return None
    try:
        return int((Decimal(str(value)) * Decimal("100")).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    except (InvalidOperation, ValueError) as exc:
        raise ValueError(f"cannot convert money value {value!r}") from exc


def text_or_none(value):
    if value is None:
        return None
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return str(value)


def phone(value):
    value = text_or_none(value)
    if not value:
        return None
    digits = "".join(ch for ch in value if ch.isdigit())
    if len(digits) == 8:
        return "+65" + digits
    if value.startswith("+"):
        return value
    return digits or value


def iso(value):
    value = text_or_none(value)
    if not value:
        return None
    if "T" in value:
        return value
    if len(value) == 10:
        return value
    return value.replace(" ", "T") + "+08:00"


def date_only(value):
    value = text_or_none(value)
    if not value:
        return None
    return value[:10]


def gender(value):
    if value in (1, "1", "male", "M"):
        return "male"
    if value in (2, "2", "female", "F"):
        return "female"
    return "unknown"


def status_from(value, deleted=None):
    if deleted in (1, "1", True):
        return "closed"
    if value in (1, 3, "1", "3", None):
        return "active"
    if value in (0, "0"):
        return "inactive"
    return "voided"


def payment_type(value, name):
    name_l = (name or "").lower()
    if value == 1 or "cash" in name_l or "现金" in name_l:
        return "cash"
    if "paynow" in name_l:
        return "paynow"
    if "nets" in name_l:
        return "nets"
    if "visa" in name_l:
        return "visa"
    if "master" in name_l:
        return "mastercard"
    if "amex" in name_l:
        return "amex"
    if value in (4, 5) or "卡金" in name_l:
        return "card_balance"
    return "other"


def transaction_type(endpoint):
    return {
        "consume": "consume",
        "topup": "topup",
        "open_card": "open_card",
        "package_sale": "package_sale",
        "card_refund": "refund",
        "package_refund": "refund",
        "sales_return": "refund",
        "withdrawal": "withdrawal",
        "repayment": "repayment",
        "gift_exchange": "exchange",
        "coupon_giving": "coupon_gift",
        "package_delay": "adjustment",
    }.get(endpoint, "consume")


def transaction_status(value):
    if value in (3, "3", None):
        return "posted"
    if value in (0, "0", 1, "1"):
        return "draft"
    return "voided"


def sql_value(value):
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "1" if value else "0"
    if isinstance(value, int):
        return str(value)
    if isinstance(value, (dict, list)):
        value = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    else:
        value = str(value)
    return "'" + value.replace("'", "''") + "'"


class ChunkWriter:
    def __init__(self):
        self.seq = 1
        self.current = None
        self.table = None
        self.columns = None
        self.rows_in_file = 0
        self.table_counts = {}
        OUT_DIR.mkdir(parents=True, exist_ok=True)

    def start(self, table, columns):
        self.close()
        self.table = table
        self.columns = columns
        self.rows_in_file = 0
        path = OUT_DIR / f"{self.seq:03d}_{table}.sql"
        self.seq += 1
        self.current = path.open("w", encoding="utf-8", newline="\n")
        self.current.write(f"-- Seed rows for {table}\n")

    def insert(self, table, columns, row):
        if self.current is None or self.table != table or self.rows_in_file >= MAX_ROWS_PER_FILE:
            self.start(table, columns)
        values = ", ".join(sql_value(row.get(col)) for col in columns)
        self.current.write(
            f"INSERT OR IGNORE INTO {table} ({', '.join(columns)}) VALUES ({values});\n"
        )
        self.rows_in_file += 1
        self.table_counts[table] = self.table_counts.get(table, 0) + 1

    def close(self):
        if self.current is not None:
            log(f"wrote {self.rows_in_file} rows to {self.current.name}")
            self.current.close()
            self.current = None


def load_stores():
    stores = {}
    for row in iter_jsonl(DATA_DIR / "stores_chain.jsonl"):
        sid = text_or_none(row.get("storeId"))
        if sid:
            stores.setdefault(sid, {}).update(row)
    for row in iter_jsonl(DATA_DIR / "store_manage.jsonl"):
        sid = text_or_none(row.get("storeId"))
        if sid:
            stores.setdefault(sid, {}).update(row)
    return dict(sorted(stores.items()))


def store_row(row):
    sid = text_or_none(row.get("storeId"))
    name = text_or_none(row.get("storeName")) or sid
    return {
        "id": sid,
        "enterprise_id": ENTERPRISE_ID,
        "name": name,
        "brand_name": name,
        "legacy_store_id": sid,
        "address_line1": None,
        "address_line2": None,
        "postal_code": None,
        "phone_e164": phone(row.get("principalMobile")),
        "timezone": "Asia/Singapore",
        "status": "active",
        "opened_at": None,
        "closed_at": None,
        "created_at": NOW,
        "updated_at": NOW,
        "deleted_at": None,
    }


def member_row(row):
    return {
        "id": text_or_none(row.get("memberId")),
        "enterprise_id": ENTERPRISE_ID,
        "store_id": text_or_none(row.get("storeId")),
        "legacy_member_id": text_or_none(row.get("memberId")),
        "full_name": text_or_none(row.get("memberName")) or "Unknown member",
        "search_code": text_or_none(row.get("memberProfile")),
        "gender": gender(row.get("memberGender")),
        "phone_e164": phone(row.get("memberMobile")),
        "nric_fin": None,
        "birthday": date_only(row.get("memberBirthday")),
        "birthday_calendar": "gregorian" if row.get("memberBirthdayType") in (None, 1, "1") else "lunar",
        "preferred_language": "en",
        "joined_at": None,
        "last_visit_at": iso(row.get("lastConsumeTime")),
        "consume_count": int(row.get("consumeCount") or 0),
        "source_channel": "enterprise_jsonl",
        "status": "active",
        "created_at": NOW,
        "updated_at": NOW,
        "deleted_at": None,
    }


def employee_row(row):
    return {
        "id": text_or_none(row.get("id")),
        "enterprise_id": ENTERPRISE_ID,
        "store_id": text_or_none(row.get("storeId")),
        "employee_no": text_or_none(row.get("number")),
        "full_name": text_or_none(row.get("name")) or text_or_none(row.get("nickname")) or "Unknown employee",
        "display_name": text_or_none(row.get("nickname")) or text_or_none(row.get("name")),
        "gender": gender(row.get("gender")),
        "phone_e164": phone(row.get("mobile")),
        "login_name": text_or_none(row.get("loginAccount")),
        "login_phone_e164": phone(row.get("loginMobile")),
        "nric_fin": None,
        "department_id": None,
        "role_id": None,
        "employee_type": "management" if text_or_none(row.get("postName")) == "经理" else "hybrid",
        "hire_date": date_only(row.get("hireDate")),
        "termination_date": None,
        "allow_login": 1 if row.get("loginStatus") == 1 else 0,
        "status": status_from(row.get("status"), row.get("isDelete")),
        "legacy_employee_ref": text_or_none(row.get("sourceEmployeeId")),
        "created_at": iso(row.get("createTime")) or NOW,
        "updated_at": NOW,
        "deleted_at": None,
    }


def card_type_rows(row, store_ids):
    for sid in store_ids:
        yield {
            "id": f"card_type:{sid}:{text_or_none(row.get('id'))}",
            "enterprise_id": ENTERPRISE_ID,
            "store_id": sid,
            "name": text_or_none(row.get("name")) or text_or_none(row.get("id")),
            "opening_amount": 0,
            "gift_amount": 0,
            "service_discount_pct": 0,
            "product_discount_pct": 0,
            "status": "active",
            "created_at": NOW,
            "updated_at": NOW,
            "deleted_at": None,
        }


def payment_method_rows(row, store_ids):
    raw_store = text_or_none(row.get("storeId"))
    target_stores = [raw_store] if raw_store else store_ids
    for sid in target_stores:
        yield {
            "id": f"payment_method:{sid}:{text_or_none(row.get('paymentId'))}",
            "enterprise_id": ENTERPRISE_ID,
            "store_id": sid,
            "method_type": payment_type(row.get("paymentType"), row.get("paymentName")),
            "display_name": text_or_none(row.get("paymentName")) or text_or_none(row.get("paymentId")),
            "fee_pct": 0,
            "fixed_fee": 0,
            "status": "active",
            "created_at": NOW,
            "updated_at": NOW,
            "deleted_at": None,
        }


def inventory_rows(row, store_ids):
    source_id = text_or_none(row.get("id"))
    parent_id = text_or_none(row.get("parentId"))
    name = text_or_none(row.get("name")) or source_id
    products = row.get("productBaseVos") or []
    for sid in store_ids:
        category_id = f"product_category:{sid}:{source_id}"
        yield "category", {
            "id": category_id,
            "enterprise_id": ENTERPRISE_ID,
            "store_id": sid,
            "name": name,
            "parent_category_id": None if parent_id in (None, "0") else f"product_category:{sid}:{parent_id}",
            "legacy_category_id": source_id,
            "status": "active",
            "created_at": NOW,
            "updated_at": NOW,
            "deleted_at": None,
        }
        for product in products:
            specs = product.get("specsValueBaseVos") or [{}]
            first_spec = specs[0] if specs else {}
            pid = text_or_none(product.get("productId"))
            yield "product", {
                "id": f"product:{sid}:{pid}",
                "enterprise_id": ENTERPRISE_ID,
                "store_id": sid,
                "name": text_or_none(product.get("productName")) or pid,
                "category": name,
                "sku": text_or_none(product.get("productBarCode")) or text_or_none(product.get("searchCode")),
                "list_price": cents(first_spec.get("price")) or 0,
                "status": status_from(product.get("status")),
                "created_at": NOW,
                "updated_at": NOW,
                "deleted_at": None,
            }


def transaction_row(row):
    amount = cents(row.get("paymentAmount")) or 0
    endpoint = text_or_none(row.get("_endpoint")) or "unknown"
    paid_used = 0
    gift_used = 0
    for item in row.get("paymentItem") or []:
        name = text_or_none(item.get("paymentName")) or ""
        item_amount = cents(item.get("paymentAmount")) or 0
        if "赠送" in name:
            gift_used += item_amount
        elif "卡金" in name:
            paid_used += item_amount
    return {
        "id": text_or_none(row.get("id")),
        "enterprise_id": ENTERPRISE_ID,
        "store_id": text_or_none(row.get("storeId")) or text_or_none(row.get("_store_id")),
        "transaction_no": text_or_none(row.get("orderSn")) or text_or_none(row.get("id")),
        "manual_no": text_or_none(row.get("orderCustomerSn")),
        "transaction_type": transaction_type(endpoint),
        "status": transaction_status(row.get("status")),
        "member_id": text_or_none(row.get("memberId")),
        "member_card_id": None,
        "cashier_employee_id": text_or_none(row.get("createBy")),
        "settled_by_employee_id": text_or_none(row.get("operationEmployeeId")),
        "transaction_at": iso(row.get("orderDate")) or iso(row.get("createTime")) or NOW,
        "gross_amount": amount,
        "discount_amount": 0,
        "net_amount": amount,
        "gst_amount": 0,
        "paid_balance_used": paid_used,
        "gift_balance_used": gift_used,
        "points_delta": cents(row.get("integralOperation")) or 0,
        "legacy_source": endpoint,
        "source_payload": row,
        "remarks": text_or_none(row.get("remark")),
        "created_at": iso(row.get("createTime")) or NOW,
        "updated_at": NOW,
        "deleted_at": None,
    }


def main():
    order_files = require_sources()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for stale in sorted(OUT_DIR.glob("*.sql")):
        stale.write_text(f"-- superseded by build_seed.py on {NOW}\n", encoding="utf-8")

    log("source row counts:")
    for path in SOURCES:
        log(f"  {path.name}: {count_jsonl(path)}")
    for path in order_files:
        log(f"  orders/{path.name}: {count_jsonl(path)}")

    writer = ChunkWriter()
    stores = load_stores()
    store_ids = sorted(stores)

    writer.insert("enterprises", ENTERPRISE_COLUMNS, {
        "id": ENTERPRISE_ID,
        "name": ENTERPRISE_NAME,
        "legal_name": "new gen101-Enterprise",
        "uen": None,
        "default_currency": "SGD",
        "gst_registered": 1,
        "status": "active",
        "created_at": NOW,
        "updated_at": NOW,
        "deleted_at": None,
    })
    for row in stores.values():
        writer.insert("stores", STORE_COLUMNS, store_row(row))

    for row in iter_jsonl(DATA_DIR / "inventory_categories.jsonl"):
        for kind, mapped in inventory_rows(row, store_ids):
            if kind == "category":
                writer.insert("product_categories", PRODUCT_CATEGORY_COLUMNS, mapped)
            else:
                writer.insert("products", PRODUCT_COLUMNS, mapped)

    for row in iter_jsonl(DATA_DIR / "members_ALL_enterprise.jsonl"):
        writer.insert("members", MEMBER_COLUMNS, member_row(row))

    for row in iter_jsonl(DATA_DIR / "employees_new-gen101.jsonl"):
        writer.insert("employees", EMPLOYEE_COLUMNS, employee_row(row))

    for row in iter_jsonl(DATA_DIR / "chain_money_meal.jsonl"):
        for mapped in card_type_rows(row, store_ids):
            writer.insert("card_types", CARD_TYPE_COLUMNS, mapped)

    for row in iter_jsonl(DATA_DIR / "payment_methods.jsonl"):
        for mapped in payment_method_rows(row, store_ids):
            writer.insert("payment_methods", PAYMENT_METHOD_COLUMNS, mapped)

    for path in order_files:
        for row in iter_jsonl(path):
            writer.insert("transactions", TRANSACTION_COLUMNS, transaction_row(row))

    writer.close()
    log("target row counts:")
    for table, count in sorted(writer.table_counts.items()):
        log(f"  {table}: {count}")


if __name__ == "__main__":
    main()
