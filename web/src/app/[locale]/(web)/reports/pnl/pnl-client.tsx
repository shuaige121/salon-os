'use client';

import { ReportUnavailable } from '@/components/reports/report-unavailable';

export function PnlClient(_props: { locale?: string }) {
  return <ReportUnavailable title="P&L 报表未接入真实财务口径" note="需要先锁定成本、工资、租金和费用口径，再接入后端聚合。" />;
}
