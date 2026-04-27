import type { AnyRow, IngestKind } from "./types";

const REQUIRED: Record<IngestKind, string[]> = {
  employees: ["id", "display_name", "name_normalized"],
  customers: ["id"],
  orders: ["id", "entity_id", "store_id", "kind", "transaction_at", "gross_cents"]
};

export function validateRows(kind: IngestKind, rows: AnyRow[]) {
  const required = REQUIRED[kind];
  const valid: AnyRow[] = [];
  const invalid: Array<{ row: AnyRow; reason: string }> = [];
  for (const row of rows) {
    const missing: string[] = [];
    for (const k of required) {
      const v = row[k];
      if (v === undefined || v === null || v === "") missing.push(k);
    }
    if (missing.length) {
      invalid.push({ row, reason: `missing:${missing.join(",")}` });
    } else {
      valid.push(row);
    }
  }
  return { valid, invalid };
}
