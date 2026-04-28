'use client';

import { ReportUnavailable } from '@/components/reports/report-unavailable';

export function GstClient(_props: { locale?: string }) {
  return <ReportUnavailable title="GST 报表未接入真实税务汇总" note="需要订单 GST、退款、税率版本和法人范围聚合后再开放。" />;
}
