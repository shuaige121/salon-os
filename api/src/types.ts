export interface Env {
  APP_ENV: string;
  PUBLIC_BASE_URL: string;
  TOKENS: KVNamespace;
  CACHE: KVNamespace;
  IMPORTS: R2Bucket;
  DOCS: R2Bucket;
  RECEIPTS: R2Bucket;
  DB: D1Database;
  INGEST_SECRET?: string;
  JWT_SECRET?: string;
}
