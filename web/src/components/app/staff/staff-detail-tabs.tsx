'use client';

import { useTranslations } from 'next-intl';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { ClientEmployee } from '@/lib/fixtures/staff';
import { SalaryPanel } from './salary-panel';
import { SchedulePanel } from './schedule-panel';
import { StaffAttendancePanel } from './attendance-panel';
import { CommissionPanel } from './commission-panel';
import { DevicesPanel } from './devices-panel';

/**
 * 5-tab layout per A4 scope §2. Radix Tabs; state lives in URL hash via the
 * `value`/`onValueChange` pair once Phase-3 deep links arrive. For MVP the
 * default tab is "salary" because that's the finance / owner landing tab.
 */
export function StaffDetailTabs({
  employee,
  locale
}: {
  employee: ClientEmployee;
  locale: string;
}) {
  const t = useTranslations('staff.detail.tabs');
  return (
    <Tabs defaultValue="salary">
      <TabsList>
        <TabsTrigger value="salary">{t('salary')}</TabsTrigger>
        <TabsTrigger value="schedule">{t('schedule')}</TabsTrigger>
        <TabsTrigger value="attendance">{t('attendance')}</TabsTrigger>
        <TabsTrigger value="commission">{t('commission')}</TabsTrigger>
        <TabsTrigger value="devices">{t('devices')}</TabsTrigger>
      </TabsList>
      <TabsContent value="salary">
        <SalaryPanel employee={employee} locale={locale} />
      </TabsContent>
      <TabsContent value="schedule">
        <SchedulePanel employee={employee} />
      </TabsContent>
      <TabsContent value="attendance">
        <StaffAttendancePanel employee={employee} />
      </TabsContent>
      <TabsContent value="commission">
        <CommissionPanel employee={employee} locale={locale} />
      </TabsContent>
      <TabsContent value="devices">
        <DevicesPanel employee={employee} />
      </TabsContent>
    </Tabs>
  );
}
