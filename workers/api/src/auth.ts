import type { Env } from "./types";

export function authorizeAudit(request: Request, env: Env): boolean {
  if (!env.API_READ_KEY) return false;
  const header = request.headers.get("Authorization");
  return header === `Bearer ${env.API_READ_KEY}`;
}
