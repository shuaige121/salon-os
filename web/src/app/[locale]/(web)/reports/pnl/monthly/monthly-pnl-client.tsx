'use client';

import { ReportUnavailable } from '@/components/reports/report-unavailable';

export function MonthlyPnlClient(_props: { locale?: string }) {
  return <ReportUnavailable title="月度 P&L 未接入真实成本和费用" note="需要收入、工资、租金、税费、营销和其他费用聚合后再开放。" />;
}
