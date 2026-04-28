'use client';

import { ReportUnavailable } from '@/components/reports/report-unavailable';

export function CustomerOverviewClient(_props: { locale?: string }) {
  return <ReportUnavailable title="会员概览报表未接入真实聚合" note="需要会员活跃、留存、余额和新增客户聚合接口后再开放。" />;
}
