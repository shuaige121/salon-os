'use client';

import { ReportUnavailable } from '@/components/reports/report-unavailable';

export function MemberBalanceClient(_props: { locale?: string }) {
  return <ReportUnavailable title="会员余额报表未接入真实卡余额聚合" note="需要 member_cards 和 card_transactions 聚合接口后再开放。" />;
}
