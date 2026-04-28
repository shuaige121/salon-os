'use client';

import { ReportUnavailable } from '@/components/reports/report-unavailable';

export function AuditClient(_props: { locale?: string }) {
  return <ReportUnavailable title="审计报表未接入真实查询" note="需要按审计日志表补筛选、导出、权限和逐项详情后再开放。" />;
}
