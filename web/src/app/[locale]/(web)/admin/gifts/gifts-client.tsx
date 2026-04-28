'use client';

import { AdminUnavailable } from '@/components/admin/admin-unavailable';

export function GiftsAdminClient(_props: { role: string; locale: 'zh-CN' | 'en' }) {
  return <AdminUnavailable title="礼品管理" note="需要真实礼品、库存、发行、核销和审计接口后再开放。" />;
}
