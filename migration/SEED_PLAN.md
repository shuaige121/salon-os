# D1 Seed Plan

Cloudflare D1 target:

- Account: `f41aba71244aebf80643767410bb1dfc`
- Database: `salon`
- Database id: `cc4ea6f1-90cd-49b7-8076-01744ca43dc2`

## Sources and Row Counts

| Source | Target | Rows |
| --- | --- | ---: |
| `stores_chain.jsonl` + `store_manage.jsonl` | `stores` | 17 + 16 source rows, merged to 17 stores |
| generated enterprise anchor | `enterprises` | 1 |
| `inventory_categories.jsonl` | `product_categories` + `products` | 22 categories; products are expanded per store |
| `members_ALL_enterprise.jsonl` | `members` | 35,172 |
| `employees_new-gen101.jsonl` | `employees` | 40 |
| `chain_money_meal.jsonl` | `card_types` | 22 source rows, expanded per store |
| `payment_methods.jsonl` | `payment_methods` | 14 source rows, expanded per store when global |
| `orders/card_refund.jsonl` | `transactions` | 30 |
| `orders/consume.jsonl` | `transactions` | 494,274 |
| `orders/coupon_giving.jsonl` | `transactions` | 0 |
| `orders/gift_exchange.jsonl` | `transactions` | 0 |
| `orders/open_card.jsonl` | `transactions` | 14,216 |
| `orders/package_delay.jsonl` | `transactions` | 14 |
| `orders/package_refund.jsonl` | `transactions` | 5,512 |
| `orders/package_sale.jsonl` | `transactions` | 16,555 |
| `orders/repayment.jsonl` | `transactions` | 481 |
| `orders/sales_return.jsonl` | `transactions` | 0 |
| `orders/topup.jsonl` | `transactions` | 26,941 |
| `orders/withdrawal.jsonl` | `transactions` | 101 |

Total order rows expected for `transactions`: 558,124.

## SQL Chunking

The builder emits one `INSERT OR IGNORE` statement per row and rotates files at 50,000 rows. This keeps each D1 execute input bounded and gives a natural retry unit. Expected output:

- Small dimension/config tables: one file each, usually under 1 MB.
- `members`: one file, roughly 10-20 MB depending on escaped text.
- `transactions`: 12 files, the first 11 with 50,000 rows and the final file with 8,124 rows; transaction payload JSON makes these the largest chunks.

## Runtime Estimate

Wrangler runtime depends on network latency and D1 remote ingest speed. With 50,000-row chunks:

| Table group | Files | Estimated runtime |
| --- | ---: | ---: |
| Migration | 1 | 1-3 min |
| Enterprise/stores/config/products/employees | about 7 | 3-8 min |
| Members | 1 | 3-8 min |
| Transactions | 12 | 30-90 min |
| Total | about 21 | 40-110 min |

Joe requested a 7-day spread. If D1 accepts the 50,000-row chunks reliably, run it all in one night instead. The batching assumption is that each file is small enough for one `wrangler d1 execute --remote --file` call, failures are isolated to one lexical chunk, and `INSERT OR IGNORE` makes retries idempotent.

## Risk Checklist

- Rate limits: if D1 or Wrangler throttles, stop at the failed file and resume from that file after a cool-down.
- Transaction size: if a 50,000-row transaction chunk is rejected, lower `MAX_ROWS_PER_FILE` in `seed/build_seed.py` and regenerate the SQL files.
- Retry strategy: rerun the failed file first; `INSERT OR IGNORE` prevents duplicate primary-key inserts.
- Foreign keys: migration enables `PRAGMA foreign_keys = ON`; parent tables load before child tables.
- View indexes: PostgreSQL materialized-view indexes cannot be recreated on SQLite plain views. They are retained as comments in the migration for traceability.
