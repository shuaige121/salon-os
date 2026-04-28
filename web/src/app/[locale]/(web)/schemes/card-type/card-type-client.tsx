'use client';

import { SchemeUnavailable } from '@/components/schemes/scheme-unavailable';

export function CardTypePage({ title, subtitle }: { locale: 'zh-CN' | 'en'; title: string; subtitle: string }) {
  return (
    <SchemeUnavailable
      title={title}
      subtitle={subtitle}
      note="会员卡类型需要 member_card_types 的完整 CRUD、审计和 POS 卖卡链路后再开放。"
    />
  );
}
