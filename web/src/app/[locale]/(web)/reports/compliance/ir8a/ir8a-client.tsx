'use client';

import { ReportUnavailable } from '@/components/reports/report-unavailable';

export function Ir8aClient(_props: { locale?: string }) {
  return <ReportUnavailable title="IR8A 报表未接入真实工资结果" note="需要年度工资、福利、税务员工资料和导出校验后再开放。" />;
}
