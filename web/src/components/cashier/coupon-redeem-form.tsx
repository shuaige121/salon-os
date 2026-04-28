'use client';

import { CashierUnavailable } from '@/components/cashier/cashier-unavailable';

export function CouponRedeemForm() {
  return (
    <CashierUnavailable
      title="优惠券核销表单未启用"
      note="此组件已停止使用 fixture 查询；等待真实券码接口接入。"
    />
  );
}
