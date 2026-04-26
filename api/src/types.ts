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
  AUTH_COOKIE_DOMAIN?: string;
  MRRJ_SYNC_ENABLED?: string;
  MRRJ_SYNC_SECRET?: string;
  MRRJ_MOBILE?: string;
  MRRJ_PASSWORD?: string;
  MRRJ_STORE_IDS?: string;
  MRRJ_SYNC_ENDPOINTS?: string;
  MRRJ_SYNC_MAX_RECORDS?: string;
}
