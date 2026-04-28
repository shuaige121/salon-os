'use client';

import { SchemeUnavailable } from '@/components/schemes/scheme-unavailable';

export function CouponPage({ title, subtitle }: { locale: 'zh-CN' | 'en'; title: string; subtitle: string }) {
  return (
    <SchemeUnavailable
      title={title}
      subtitle={subtitle}
      note="优惠券方案需要发行、核销、冲销和审计接口后再开放；当前不再使用 mock 服务和本地保存。"
    />
  );
}
