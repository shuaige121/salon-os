'use client';

import { ReportUnavailable } from '@/components/reports/report-unavailable';

export function RfmClient(_props: { locale?: string }) {
  return <ReportUnavailable title="RFM 报表未接入真实会员消费聚合" note="需要 recency、frequency、monetary 分层接口后再开放。" />;
}
