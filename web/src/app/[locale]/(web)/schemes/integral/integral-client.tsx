'use client';

import { SchemeUnavailable } from '@/components/schemes/scheme-unavailable';

export function IntegralPage({ title, subtitle }: { locale: 'zh-CN' | 'en'; title: string; subtitle: string }) {
  return (
    <SchemeUnavailable
      title={title}
      subtitle={subtitle}
      note="积分规则需要真实积分流水、会员详情和收银结算联动后再开放；本地规则已停用。"
    />
  );
}
