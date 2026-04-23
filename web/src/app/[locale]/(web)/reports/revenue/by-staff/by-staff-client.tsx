'use client';

import { useState, useMemo } from 'react';
import useSWR from 'swr';
import { Card, CardContent } from '@/components/ui/card';
import { REVENUE_BY_STAFF } from '@/lib/fixtures/reports/revenue';
import { formatCents, formatNumber } from '@/lib/fixtures/format';

async function fetch() { return REVENUE_BY_STAFF; }

const STORES = Array.from(new Set(REVENUE_BY_STAFF.map((r) => r.storeName))).sort();

export function RevenueByStaffClient({ locale: _locale }: { locale: string }) {
  const { data: rows } = useSWR('revenue-by-staff', fetch);
  const all = rows ?? [];
  const [store, setStore] = useState('');

  const filtered = useMemo(() => store ? all.filter((r) => r.storeName === store) : all, [all, store]);

  return (
    <div className="flex flex-col gap-4">
      <div className="space-y-1">
        <label className="text-xs font-medium uppercase tracking-wide text-foreground-soft">门店筛选</label>
        <select
          value={store}
          onChange={(e) => setStore(e.target.value)}
          className="flex h-9 rounded-sm border border-border bg-surface-elev px-3 py-1.5 text-sm text-foreground"
        >
          <option value="">全部门店</option>
          {STORES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {/* Mobile cards */}
      <div className="flex flex-col gap-2 md:hidden">
        {filtered.map((r, idx) => (
          <Card key={r.staffId}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium text-foreground">#{idx + 1} {r.staffName}</p>
                  <p className="text-xs text-foreground-soft">{r.storeName}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono font-semibold tabular-nums">{formatCents(r.revenueCents)}</p>
                  <p className="text-xs text-foreground-soft">{formatNumber(r.txCount)} 笔</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="hidden md:block">
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                <th className="px-4 py-3 font-medium">排名</th>
                <th className="px-4 py-3 font-medium">员工</th>
                <th className="px-4 py-3 font-medium">门店</th>
                <th className="px-4 py-3 text-right font-medium">营收</th>
                <th className="px-4 py-3 text-right font-medium">笔数</th>
                <th className="px-4 py-3 text-right font-medium">均价</th>
                <th className="px-4 py-3 text-right font-medium">佣金</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r, idx) => (
                <tr key={r.staffId} className="border-b border-border/50 hover:bg-accent/40">
                  <td className="px-4 py-2.5 text-foreground-soft">{idx + 1}</td>
                  <td className="px-4 py-2.5 font-medium text-foreground">{r.staffName}</td>
                  <td className="px-4 py-2.5 text-foreground-soft">{r.storeName}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCents(r.revenueCents)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(r.txCount)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCents(r.avgTicketCents)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-success">{formatCents(r.commissionCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
