'use client';

import { CashierUnavailable } from '@/components/cashier/cashier-unavailable';

export function CouponRedeemClient({ locale: _locale }: { locale: 'zh-CN' | 'en' }) {
  return (
    <CashierUnavailable
      title="优惠券核销尚未接入后端"
      note="原页面使用测试券码。需要补发行券、查询、占用、核销、冲销和订单折扣写入后再开放。"
    />
  );
}
