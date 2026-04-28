'use client';

import { ReportUnavailable } from '@/components/reports/report-unavailable';

export function CpfClient(_props: { locale?: string }) {
  return <ReportUnavailable title="CPF 申报报表未接入真实工资结果" note="需要 payroll run、CPF 参数和申报批次表后再开放。" />;
}
