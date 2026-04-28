'use client';

import { AdminUnavailable } from '@/components/admin/admin-unavailable';

export function CouponsAdminClient(_props: { role: string; locale: 'zh-CN' | 'en' }) {
  return <AdminUnavailable title="优惠券管理" note="需要真实券模板、发行、核销、作废和审计接口后再开放。" />;
}
