'use client';

import { ReportUnavailable } from '@/components/reports/report-unavailable';

export function F5Client(_props: { locale?: string }) {
  return <ReportUnavailable title="GST F5 未接入真实税务汇总" note="需要销售、退款、进项税和调整分录后再开放。" />;
}
