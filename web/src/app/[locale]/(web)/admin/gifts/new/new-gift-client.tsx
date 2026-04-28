'use client';

import { AdminUnavailable } from '@/components/admin/admin-unavailable';

export function NewGiftClient(_props: { locale: 'zh-CN' | 'en' }) {
  return <AdminUnavailable title="新建礼品" note="需要真实礼品模板、库存和审计接口后再开放。" />;
}
