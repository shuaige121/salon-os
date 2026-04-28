'use client';

import { SchemeUnavailable } from '@/components/schemes/scheme-unavailable';

export function GiftPage({ title, subtitle }: { locale: 'zh-CN' | 'en'; title: string; subtitle: string }) {
  return (
    <SchemeUnavailable
      title={title}
      subtitle={subtitle}
      note="礼券方案需要真实销售、核销、余额和作废链路后再开放；本地假 CRUD 已移除。"
    />
  );
}
