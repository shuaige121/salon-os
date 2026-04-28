'use client';

import { AdminUnavailable } from '@/components/admin/admin-unavailable';

export function IssueClient(_props: { locale: 'zh-CN' | 'en' }) {
  return <AdminUnavailable title="发行优惠券/礼品" note="需要真实发行接口、库存/余额校验和审计后再开放。" />;
}
