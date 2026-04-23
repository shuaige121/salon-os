export type IngestKind = "employees" | "customers" | "orders";

export type AnyRow = Record<string, unknown>;

export type IngestResult = {
  started_at: string;
  finished_at: string;
  duration_ms: number;
  files_processed: number;
  files_failed: number;
  files_skipped: number;
  rows_written: number;
  rows_failed: number;
  errors: Array<{ key: string; error: string }>;
};
