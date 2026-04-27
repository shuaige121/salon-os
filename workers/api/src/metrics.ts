import type { Env } from "./types";

export type MetricHandler = (env: Env) => Promise<unknown>;

// Canned SQL metric catalog is intentionally empty until m1..m30 are defined.
// /metrics/:id returns 501 for ids missing from this map.
export const metrics: Record<string, MetricHandler> = {};
