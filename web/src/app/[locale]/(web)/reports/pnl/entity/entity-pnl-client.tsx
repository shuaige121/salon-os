'use client';

import useSWR from 'swr';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent } from '@/components/ui/card';
import { ENTITY_OPTIONS } from '@/lib/fixtures/reports/gst-history';
import { seededRandom } from '@/lib/fixtures/format';
import { formatCents, formatNumber } from '@/lib/fixtures/format';
import { cn } from '@/lib/utils';

interface EntityPnlRow {
  entityId: string;
  entityName: string;
  grossRevenueCents: number;
  employeeCostCents: number;
  rentCents: number;
  overheadCents: number;
  netProfitCents: number;
  headcount: number;
}

function buildEntityPnl(): EntityPnlRow[] {
  const rand = seededRandom(2221001);
  return ENTITY_OPTIONS.map((e) => {
    const gross = Math.round((400_000_00 + rand() * 600_000_00));
    const empCost = Math.round(gross * (0.35 + rand() * 0.1));
    const rent = Math.round(gross * (0.08 + rand() * 0.05));
    const overhead = Math.round(gross * (0.04 + rand() * 0.03));
    const net = gross - empCost - rent - overhead;
    const headcount = 6 + Math.floor(rand() * 10);
    return { entityId: e.id, entityName: e.name, grossRevenueCents: gross, employeeCostCents: empCost, rentCents: rent, overheadCents: overhead, netProfitCents: net, headcount };
  }).sort((a, b) => b.grossRevenueCents - a.grossRevenueCents);
}

async function fetchEntityPnl() { return buildEntityPnl(); }

export function EntityPnlClient({ locale: _locale }: { locale: string }) {
  const { data: rows } = useSWR('entity-pnl', fetchEntityPnl);
  const entities = rows ?? [];

  const chartData = entities.map((e) => ({
    name: e.entityName.replace(' Pte Ltd', ''),
    gross: Math.round(e.grossRevenueCents / 100),
    net: Math.round(e.netProfitCents / 100)
  }));

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="p-5">
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 160 }}>
                <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" fontSize={10} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} stroke="var(--color-foreground-soft)" />
                <YAxis type="category" dataKey="name" fontSize={10} width={156} stroke="var(--color-foreground-soft)" />
                <Tooltip
                  contentStyle={{ background: 'var(--color-surface-elev)', border: '1px solid var(--color-border)', borderRadius: '0.75rem', fontSize: '0.8rem' }}
                  formatter={(v, name) => [`$${formatNumber(Number(v ?? 0))}`, name === 'gross' ? '毛营收' : '净利']}
                />
                <Bar dataKey="gross" fill="var(--color-accent)" radius={[0, 4, 4, 0]} />
                <Bar dataKey="net" fill="var(--color-primary)" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                  <th className="px-4 py-3 font-medium">法人</th>
                  <th className="px-4 py-3 text-right font-medium">毛营收</th>
                  <th className="px-4 py-3 text-right font-medium">员工成本</th>
                  <th className="px-4 py-3 text-right font-medium">租金</th>
                  <th className="px-4 py-3 text-right font-medium">其他</th>
                  <th className="px-4 py-3 text-right font-medium">净利</th>
                  <th className="px-4 py-3 text-right font-medium">人数</th>
                </tr>
              </thead>
              <tbody>
                {entities.map((e) => (
                  <tr key={e.entityId} className={cn('border-b border-border/50 hover:bg-accent/40', e.netProfitCents < 0 && 'bg-[color-mix(in_oklch,var(--color-danger)_6%,var(--color-surface-elev))]')}>
                    <td className="px-4 py-2.5 text-xs font-medium">{e.entityName.replace(' Pte Ltd', '')}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCents(e.grossRevenueCents)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground-soft">{formatCents(e.employeeCostCents)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground-soft">{formatCents(e.rentCents)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground-soft">{formatCents(e.overheadCents)}</td>
                    <td className={cn('px-4 py-2.5 text-right font-mono tabular-nums font-semibold', e.netProfitCents < 0 ? 'text-danger' : 'text-success')}>
                      {formatCents(e.netProfitCents)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(e.headcount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
