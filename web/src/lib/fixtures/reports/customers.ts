/**
 * Customer report fixtures — overview KPIs, retention, member balance.
 */

import { seededRandom } from '@/lib/fixtures/format';

// ── Types ──────────────────────────────────────────────────────────────────

export interface CustomerOverviewKpi {
  totalMembers: number;
  activeMembers: number; // visited in last 30d
  newMembersThisMonth: number;
  churnedThisMonth: number;
  totalBalanceCents: number;
  avgBalanceCents: number;
  avgVisitFrequency: number; // visits/member/month
}

export interface RetentionCohort {
  /** YYYY-MM */
  cohort: string;
  initialCount: number;
  /** Retained % at month N. Index 0 = month 0 (100%), index 1 = month 1, etc. */
  retentionPct: number[];
}

export interface BalanceBand {
  label: string;
  minCents: number;
  maxCents: number | null;
  memberCount: number;
  totalBalanceCents: number;
}

export interface MemberActivityPoint {
  /** YYYY-MM-DD */
  date: string;
  newMembers: number;
  activeMembers: number;
  churned: number;
}

// ── Overview KPIs ─────────────────────────────────────────────────────────

export const CUSTOMER_OVERVIEW: CustomerOverviewKpi = {
  totalMembers: 35172,
  activeMembers: 8240,
  newMembersThisMonth: 312,
  churnedThisMonth: 189,
  totalBalanceCents: 250_000_000, // $2.5M contract liability
  avgBalanceCents: Math.round(250_000_000 / 35172),
  avgVisitFrequency: 1.8
};

// ── Retention cohorts (6 months, 6-month horizon) ─────────────────────────

function buildRetentionCohorts(): RetentionCohort[] {
  const rand = seededRandom(5556001);
  const cohorts: RetentionCohort[] = [];
  const months = ['2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03'];
  for (const cohort of months) {
    const initialCount = 250 + Math.floor(rand() * 150);
    // Typical retention: ~70% month 1, ~55% month 2, ~45% month 3 …
    const baseRetention = [100, 68 + Math.floor(rand() * 10), 52 + Math.floor(rand() * 8), 43 + Math.floor(rand() * 7), 37 + Math.floor(rand() * 6), 32 + Math.floor(rand() * 5)];
    cohorts.push({ cohort, initialCount, retentionPct: baseRetention });
  }
  return cohorts;
}

export const RETENTION_COHORTS: RetentionCohort[] = buildRetentionCohorts();

// ── Balance bands ─────────────────────────────────────────────────────────

export const BALANCE_BANDS: BalanceBand[] = [
  { label: '$0', minCents: 0, maxCents: 1, memberCount: 12400, totalBalanceCents: 0 },
  { label: '$1–$100', minCents: 1, maxCents: 10000, memberCount: 8200, totalBalanceCents: 32_000_000 },
  { label: '$101–$500', minCents: 10001, maxCents: 50000, memberCount: 7800, totalBalanceCents: 80_000_000 },
  { label: '$501–$1,000', minCents: 50001, maxCents: 100000, memberCount: 3900, totalBalanceCents: 62_000_000 },
  { label: '$1,001–$2,000', minCents: 100001, maxCents: 200000, memberCount: 1980, totalBalanceCents: 48_000_000 },
  { label: '$2,001+', minCents: 200001, maxCents: null, memberCount: 892, totalBalanceCents: 28_000_000 }
];

// ── Member activity (daily, past 30 days) ────────────────────────────────

function buildMemberActivity(): MemberActivityPoint[] {
  const rand = seededRandom(4447001);
  const points: MemberActivityPoint[] = [];
  const today = new Date('2026-04-23');
  for (let i = 29; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const date = d.toISOString().slice(0, 10);
    const newMembers = 8 + Math.floor(rand() * 15);
    const activeMembers = 250 + Math.floor(rand() * 100);
    const churned = Math.floor(rand() * 8);
    points.push({ date, newMembers, activeMembers, churned });
  }
  return points;
}

export const MEMBER_ACTIVITY: MemberActivityPoint[] = buildMemberActivity();
