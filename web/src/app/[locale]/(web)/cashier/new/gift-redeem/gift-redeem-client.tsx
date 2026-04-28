'use client';

import { CashierUnavailable } from '@/components/cashier/cashier-unavailable';

export function GiftRedeemClient({ locale: _locale }: { locale: 'zh-CN' | 'en' }) {
  return (
    <CashierUnavailable
      title="礼品核销尚未接入后端"
      note="原页面使用测试礼品码。需要补库存、积分扣减、核销记录和订单关联后再开放。"
    />
  );
}
