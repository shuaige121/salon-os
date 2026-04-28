'use client';

import { ReportUnavailable } from '@/components/reports/report-unavailable';

export function EntityPnlClient(_props: { locale?: string }) {
  return <ReportUnavailable title="法人 P&L 未接入真实成本和营收" note="需要法人维度营收、工资、租金、税费和费用分录后再开放。" />;
}
