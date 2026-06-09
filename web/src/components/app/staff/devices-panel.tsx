'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { BindDeviceDialog } from './bind-device-dialog';
import { mockDevicesFor, type ClientEmployee } from '@/lib/fixtures/staff';

export function DevicesPanel({ employee }: { employee: ClientEmployee }) {
  const t = useTranslations('staff.detail.devices');
  const [bindOpen, setBindOpen] = useState(false);
  const devices = mockDevicesFor(employee);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t('title')}
        </h3>
        <Button variant="outline" size="sm" onClick={() => setBindOpen(true)}>
          <Plus className="size-4" /> {t('bindNew')}
        </Button>
      </div>
      {devices.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-surface/40 p-8 text-center text-sm text-muted-foreground">
          {t('empty')}
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('fp')}</TableHead>
              <TableHead>{t('label')}</TableHead>
              <TableHead>{t('boundAt')}</TableHead>
              <TableHead>{t('lastSeen')}</TableHead>
              <TableHead className="text-right">{/* actions */}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {devices.map((d) => (
              <TableRow key={d.id}>
                <TableCell className="font-mono text-sm">{d.deviceFpShort}…</TableCell>
                <TableCell className="text-sm">{d.deviceLabel}</TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {d.boundAt.slice(0, 10)}
                </TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {d.lastSeenAt.slice(0, 10)}
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="sm">
                    {t('revoke')}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <BindDeviceDialog
        open={bindOpen}
        onOpenChange={setBindOpen}
        employeeId={employee.id}
        employeeName={employee.name}
      />
    </div>
  );
}
