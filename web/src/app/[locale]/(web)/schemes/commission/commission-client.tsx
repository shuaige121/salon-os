'use client';

import { SchemeUnavailable } from '@/components/schemes/scheme-unavailable';

export function CommissionPage({ title, subtitle }: { locale: 'zh-CN' | 'en'; title: string; subtitle: string }) {
  return (
    <SchemeUnavailable
      title={title}
      subtitle={subtitle}
      note="提成规则已有后端表，但页面编辑、版本生效和工资计算联动还未完整接入；本地假 CRUD 已移除。"
    />
  );
}
