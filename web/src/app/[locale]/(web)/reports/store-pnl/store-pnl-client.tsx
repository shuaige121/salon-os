'use client';

import { ReportUnavailable } from '@/components/reports/report-unavailable';

export function StorePnlClient(_props: { locale?: string }) {
  return <ReportUnavailable title="门店 P&L 未接入真实成本和营收" note="需要门店营收、工资、租金、税费和费用聚合后再开放。" />;
}
