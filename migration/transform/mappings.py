"""Salon OS · static mappings from mrrj → new schema.

Authoritative source for entity/store/address data.
Matches docs/ENTITIES-STORES.md.
"""

# ─── 10 legal entities (9 Pte Ltd + 1 Business) ─────────────────────────
ENTITIES = [
    # id, uen, legal_name, entity_type, status
    ("ent_callista_spa",    "202019927G", "Callista Studio @ Spa Pte Ltd", "pte_ltd", "active"),
    ("ent_callista_studio", "201909787D", "Callista Studio Pte Ltd",       "pte_ltd", "active"),
    ("ent_style_fashion",   "53200073X",  "Style Fashion Salon",           "business", "struck_off"),
    ("ent_new_gen_03",      "201814809K", "New Gen @ 03 Pte Ltd",          "pte_ltd", "active"),
    ("ent_new_gen_studio",  "201731118N", "New Gen Studio Pte Ltd",        "pte_ltd", "active"),
    ("ent_dan_hana",        "202310025W", "Dan Hana Pte Ltd",              "pte_ltd", "active"),
    ("ent_bb_studio",       "202108098E", "BB Studio Pte Ltd",             "pte_ltd", "active"),
    ("ent_dan_hana_salon",  "202411592G", "Dan Hana Salon Pte Ltd",        "pte_ltd", "active"),
    ("ent_cleo_studio_spa", "202027872G", "Cleo Studio @ Spa Pte Ltd",     "pte_ltd", "active"),
    ("ent_saeloun_sijag",   "202311266E", "Saeloun Sijag Pte Ltd",         "pte_ltd", "active"),
    # S1a v1.2: placeholder entities for the 2 historical closed Callista stores
    # whose real legal entity is TBD.  needs_review on the store rows remains 1
    # so Joe can flip once confirmed.  PLACEHOLDER- UEN prefix avoids ACRA collision.
    ("ent_callista_spa_archived",    "PLACEHOLDER-CALLISTA-SPA-ARCHIVED",    "Callista@Spa (archived placeholder)",    "pte_ltd", "struck_off"),
    ("ent_callistabeauty_archived",  "PLACEHOLDER-CALLISTABEAUTY-ARCHIVED",  "callistabeauty (archived placeholder)",  "pte_ltd", "struck_off"),
]

# ─── 7 physical addresses (Tampines 826, Potong Pasir 148, Hougang 106,
#     Yishun 101, Khatib 848, Yishun 417, Jurong 503, Jurong 502, Jurong 495)
ADDRESSES = [
    # id, label, blk_unit, postal, region
    ("adr_tampines_826",    "Tampines 826",    "Blk 826 Tampines St 81 #01-82",       "520826", "Tampines"),
    ("adr_potong_pasir_148","Potong Pasir 148","Blk 148 Potong Pasir Ave 1 #01-41",   "350148", "Potong Pasir"),
    ("adr_hougang_106",     "Hougang 106",     "Blk 106 Hougang Ave 1 #01-1203",      "530106", "Hougang"),
    ("adr_yishun_101",      "Yishun 101",      "Blk 101 Yishun Ave 5 #01-69",         "760101", "Yishun"),
    ("adr_khatib_848",      "Khatib 848",      "Blk 848 Yishun St 81 #01-148",        "760848", "Khatib"),
    ("adr_yishun_417",      "Yishun 417",      "Blk 417 Yishun Ave 11 #01-335",       "760417", "Yishun"),
    ("adr_jurong_503",      "Jurong 503",      "Blk 503 Jurong West #01-839",         "640503", "Jurong"),
    ("adr_jurong_502",      "Jurong 502",      "Blk 502 Jurong West St 51 #01-825",   "640502", "Jurong"),
    ("adr_jurong_495",      "Jurong 495",      "Blk 495 Jurong West St 41 #01-86",    "640495", "Jurong"),
]

# ─── 16 stores: mrrj storeId → (entity, address, display, category, status, phone)
# closed_at = last order date in mrrj dump (from orders analysis 2026-04-22).
STORES = [
    # mrrj storeId                (entity_id,               address_id,              display_name,            brand,                           category, status, phone, closed_at, needs_review)
    ("1732148734385926145",       "ent_new_gen_03",         "adr_yishun_101",        "new gen101",            "New Gen @ 03",                  "hair",   "active", "64842688", None, 0),
    ("1732148743210741762",       "ent_new_gen_studio",     "adr_khatib_848",        "New Gen848",            "New Gen Studio",                "hair",   "active", "67371148", None, 0),
    ("1732148753520340994",       "ent_new_gen_studio",     "adr_jurong_503",        "callista503",           "New Gen Studio",                "hair",   "active", "62781588", None, 0),
    ("1732148748696891393",       "ent_callista_spa",       "adr_tampines_826",      "Callista826",           "Callista Studio @ Spa",         "hair",   "active", "67887888", None, 0),
    ("1732148751230251009",       "ent_callista_spa",       "adr_tampines_826",      "callista studio beauty","Callista Studio @ Spa (Beauty)","beauty", "active", "67887888", None, 0),
    ("1732148746041896961",       "ent_callista_studio",    "adr_potong_pasir_148",  "Callista Studio",       "Callista Studio",               "hair",   "active", "62811588", None, 0),
    ("1684250984155914242",       "ent_bb_studio",          "adr_jurong_502",        "bbstudio502",           "BB Studio",                     "beauty", "active", "62782788", None, 0),
    ("1732148758255710209",       "ent_saeloun_sijag",      "adr_jurong_495",        "Cleo@spa",              "Saeloun Sijag (Hair)",          "hair",   "active", "66652788", None, 0),
    ("1732148760608714753",       "ent_cleo_studio_spa",    "adr_jurong_495",        "Cleo Beauty",           "Cleo Studio @ Spa",             "beauty", "active", "66652788", None, 0),
    ("1732148740463472642",       "ent_dan_hana",           "adr_yishun_417",        "Dan Hana",              "Dan Hana",                      "hair",   "active", "64545688", None, 0),
    ("1732148765071454210",       "ent_dan_hana",           "adr_yishun_417",        "Dan Hana beauty",       "Dan Hana (Beauty)",             "beauty", "active", "64545688", None, 0),
    # closed stores
    ("1732148737821061121",       "ent_style_fashion",      "adr_hougang_106",       "Style Fashion",         "Style Fashion Salon",           "hair",   "closed", "69357988", "2026-03-31", 0),
    ("1801536554910609410",       "ent_style_fashion",      "adr_hougang_106",       "Style beauty",          "Style Fashion Salon (Beauty)",  "beauty", "closed", "69357988", "2026-03-22", 0),
    ("1852191056278523906",       "ent_dan_hana_salon",     "adr_jurong_502",        "Dan Hana502",           "Dan Hana Salon (legacy)",       "hair",   "closed", "62782788", "2025-04-22", 1),
    # historical closed · legal entity unknown, linked to placeholder entities (S1a v1.2)
    ("1732148755885928450",       "ent_callista_spa_archived",   None,                    "Callista@Spa",          "Callista@Spa (archived)",       "both",   "closed", None,        "2024-06-07", 1),
    ("1732148762856861698",       "ent_callistabeauty_archived", None,                    "callistabeauty",        "callistabeauty (archived)",     "beauty", "closed", None,        "2023-04-25", 1),
]


def sql_literal(v):
    """Escape a Python value for SQLite SQL literal."""
    if v is None:
        return "NULL"
    if isinstance(v, bool):
        return "1" if v else "0"
    if isinstance(v, (int, float)):
        return str(v)
    s = str(v).replace("'", "''")
    return f"'{s}'"
