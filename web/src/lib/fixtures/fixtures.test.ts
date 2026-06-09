import { describe, it, expect } from 'vitest';
import { parseDollarsToCents } from '@/lib/money';
import { EMPLOYEE_REGISTRY } from '@/lib/fixtures/employees';
import { ORDERS } from '@/lib/fixtures/orders';
import { buildEmployeePnlFromOrders } from '@/lib/fixtures/reports';
import { MOCK_MEMBERS, getPointsLedger, getConsumeOrders } from '@/lib/fixtures/members';

// Regression tests for the fixture money/identity bugs fixed in the W1 audit pass.

describe('money.parseDollarsToCents', () => {
  it('parses plain non-negative decimals', () => {
    expect(parseDollarsToCents('12.30')).toBe(1230);
    expect(parseDollarsToCents('0.5')).toBe(50);
    expect(parseDollarsToCents('100')).toBe(10000);
    expect(parseDollarsToCents('')).toBe(0);
  });
  it('rejects hex / scientific / negative / >2dp (no bogus tenders)', () => {
    expect(parseDollarsToCents('0x10')).toBe(0);
    expect(parseDollarsToCents('1e3')).toBe(0);
    expect(parseDollarsToCents('-5')).toBe(0);
    expect(parseDollarsToCents('12.345')).toBe(0);
  });
});

describe('employee registry — single source of truth', () => {
  it('has 60 unique ids', () => {
    expect(EMPLOYEE_REGISTRY).toHaveLength(60);
    expect(new Set(EMPLOYEE_REGISTRY.map((e) => e.id)).size).toBe(60);
  });

  it('orders reference registry identities — no cross-fixture name collision', () => {
    const byId = new Map(EMPLOYEE_REGISTRY.map((e) => [e.id, e]));
    for (const o of ORDERS) {
      expect(byId.get(o.serviceEmployeeId)?.name).toBe(o.serviceEmployeeName);
    }
  });

  it('P&L rows match registry names and have an active spread (not all inactive)', () => {
    const byId = new Map(EMPLOYEE_REGISTRY.map((e) => [e.id, e]));
    const rows = buildEmployeePnlFromOrders();
    for (const r of rows) {
      const e = byId.get(r.id);
      if (e) expect(r.name).toBe(e.name);
    }
    expect(rows.filter((r) => r.status === 'active').length).toBeGreaterThan(0);
  });
});

describe('members fixtures', () => {
  it('points ledger final balance equals member.points', () => {
    for (const m of MOCK_MEMBERS.slice(0, 12)) {
      const rows = getPointsLedger(m.id);
      if (rows.length) {
        expect(rows[rows.length - 1]!.balanceAfter).toBe(m.points);
      }
    }
  });

  it('consume order amounts are dollars-as-cents, not 100x inflated', () => {
    const orders = getConsumeOrders(MOCK_MEMBERS[0]!.id);
    for (const o of orders) {
      expect(o.amountCents).toBeGreaterThanOrEqual(6000); // >= $60
      expect(o.amountCents).toBeLessThan(100000); // << the old $11,200 bug
    }
  });
});

describe('orders — GST is a tax component, not a tender method', () => {
  it('gstCents = round(9/109 of |paymentAmount|) and no payment item named GST', () => {
    for (const o of ORDERS.slice(0, 80)) {
      expect(Math.abs(o.gstCents)).toBe(Math.round((Math.abs(o.paymentAmount) * 9) / 109));
      expect(o.paymentItem.some((p) => (p.name as string) === 'GST')).toBe(false);
    }
  });
});
