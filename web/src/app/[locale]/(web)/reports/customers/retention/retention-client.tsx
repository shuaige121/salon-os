'use client';

import { ReportUnavailable } from '@/components/reports/report-unavailable';

export function RetentionClient(_props: { locale?: string }) {
  return <ReportUnavailable title="留存报表未接入真实 cohort 计算" note="需要按首购月、复购窗口和门店范围生成 cohort 后再开放。" />;
}
