'use client';

import { ReportUnavailable } from '@/components/reports/report-unavailable';

export function PayrollReportClient(_props: { locale?: string }) {
  return <ReportUnavailable title="工资报表未接入真实 payroll run" note="需要考勤汇总、薪资规则、扣款和审批后的 payroll run 后再开放。" />;
}
