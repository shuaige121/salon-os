'use client';

import { SchemeUnavailable } from '@/components/schemes/scheme-unavailable';

export function TimesCardPage({ title, subtitle }: { locale: 'zh-CN' | 'en'; title: string; subtitle: string }) {
  return (
    <SchemeUnavailable
      title={title}
      subtitle={subtitle}
      note="次卡方案需要 member_card_types、次数扣减、退款和 POS 核销链路后再开放。"
    />
  );
}
