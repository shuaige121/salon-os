'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Info } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { type AttendancePunch } from '@/lib/fixtures/staff';
import useSWR from 'swr';
import { isLiveMode, swrApi } from '@/lib/api';

interface BoardRow extends AttendancePunch {
  employeeName: string;
  storeName: string;
}

const sgDate = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Singapore' }).format(d);
const sgTime = (d: Date) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Singapore',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(d);

type ApiAtt = {
  id: string;
  employee_id: string | null;
  employee_name: string;
  store_id: string | null;
  punched_at: string;
  kind: string;
  confidence: number | string;
  flagged: boolean;
  signals_json: Record<string, boolean>;
};
function apiToBoardRow(a: ApiAtt): BoardRow {
  const dt = new Date(a.punched_at);
  const time = sgTime(dt);
  const sig = a.signals_json || {};
  return {
    id: a.id,
    employeeId: a.employee_id ?? '',
    storeId: a.store_id ?? '',
    date: sgDate(dt),
    clockIn: a.kind === 'out' ? null : time,
    clockOut: a.kind === 'out' ? time : null,
    confidence: Number(a.confidence) || 0,
    flagged: !!a.flagged,
    missing: [],
    signals: {
      ip: sig.ip ?? true,
      gps: sig.gps ?? true,
      deviceFp: sig.deviceFp ?? true,
      cookie: sig.cookie ?? true,
      ua: sig.ua ?? true
    },
    employeeName: a.employee_name ?? '',
    storeName: a.store_id ?? '—'
  };
}

export function AttendanceBoardClient({ rows }: { rows: BoardRow[] }) {
  const t = useTranslations('staff.attendanceBoard');
  const [tab, setTab] = useState<'all' | 'flagged' | 'today'>('flagged');
  const [selected, setSelected] = useState<BoardRow | null>(null);

  const live = isLiveMode();
  const { data: liveResp } = useSWR<{ data: ApiAtt[] }>(live ? '/attendance' : null, swrApi);
  const sourceRows = liveResp?.data ? liveResp.data.map(apiToBoardRow) : rows;
  const today = live ? sgDate(new Date()) : '2026-04-22';

  const visible = useMemo(() => {
    if (tab === 'flagged') return sourceRows.filter((r) => r.flagged);
    if (tab === 'today') return sourceRows.filter((r) => r.date === today);
    return sourceRows;
  }, [sourceRows, tab, today]);

  return (
    <div className="flex flex-col gap-4">
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList>
          <TabsTrigger value="all">{t('tabs.all')}</TabsTrigger>
          <TabsTrigger value="flagged">{t('tabs.flagged')}</TabsTrigger>
          <TabsTrigger value="today">{t('tabs.today')}</TabsTrigger>
        </TabsList>
      </Tabs>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('table.date')}</TableHead>
            <TableHead>{t('table.employee')}</TableHead>
            <TableHead>{t('table.store')}</TableHead>
            <TableHead>{t('table.clockIn')}</TableHead>
            <TableHead>{t('table.missing')}</TableHead>
            <TableHead className="text-right">{t('table.confidence')}</TableHead>
            <TableHead>{t('table.signals')}</TableHead>
            <TableHead className="text-right">{t('table.actions')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.length === 0 ? (
            <TableRow>
              <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                {t('empty')}
              </TableCell>
            </TableRow>
          ) : (
            visible.map((r) => (
              <TableRow key={r.id} className={r.flagged ? 'bg-[color-mix(in_oklch,var(--color-danger)_8%,var(--color-surface))]' : undefined}>
                <TableCell className="font-mono text-sm">{r.date}</TableCell>
                <TableCell>
                  <div className="flex flex-col">
                    <span className="text-sm font-medium">{r.employeeName}</span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {r.employeeId}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="text-sm">{r.storeName}</TableCell>
                <TableCell className="font-mono text-sm tabular-nums">
                  {r.clockIn ?? '—'}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {r.missing.length === 0 ? (
                      <span className="text-xs text-muted-foreground">—</span>
                    ) : (
                      r.missing.map((m) => (
                        <Badge key={m} variant="danger">
                          {t(`missing.${m}`)}
                        </Badge>
                      ))
                    )}
                  </div>
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums">
                  {r.confidence}
                </TableCell>
                <TableCell>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelected(r)}
                    className="gap-1"
                  >
                    <Info className="size-4" /> {t('table.signalsDetail')}
                  </Button>
                </TableCell>
                <TableCell className="text-right">
                  <div className="inline-flex gap-1">
                    <Button variant="ghost" size="sm">
                      {t('table.approve')}
                    </Button>
                    <Button variant="ghost" size="sm">
                      {t('table.reject')}
                    </Button>
                    <Button variant="outline" size="sm">
                      {t('table.reclock')}
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <Dialog
        open={selected !== null}
        onOpenChange={(v) => {
          if (!v) setSelected(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('signalDialog.title')}</DialogTitle>
            {selected ? (
              <DialogDescription>
                {selected.employeeName} · {selected.storeName} · {selected.date}{' '}
                {selected.clockIn ?? ''}
              </DialogDescription>
            ) : null}
          </DialogHeader>
          {selected ? (
            <ul className="space-y-2 text-sm">
              <SignalRow ok={selected.signals.ip} label={t('signalDialog.ip')} />
              <SignalRow ok={selected.signals.gps} label={t('signalDialog.gps')} />
              <SignalRow
                ok={selected.signals.deviceFp}
                label={t('signalDialog.deviceFp')}
              />
              <SignalRow ok={selected.signals.cookie} label={t('signalDialog.cookie')} />
              <SignalRow ok={selected.signals.ua} label={t('signalDialog.ua')} />
            </ul>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SignalRow({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className="flex items-center justify-between rounded-md border border-border bg-surface/50 px-3 py-2">
      <span>{label}</span>
      <span className={ok ? 'text-[var(--color-success)]' : 'text-[var(--color-danger)]'}>
        {ok ? '✓' : '✗'}
      </span>
    </li>
  );
}
