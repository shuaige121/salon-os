'use client';

import { CashierUnavailable } from '@/components/cashier/cashier-unavailable';

export function DiscountApplyForm() {
  return (
    <CashierUnavailable
      title="折扣申请表单未启用"
      note="此组件已停止使用固定 demo 金额；等待当前订单上下文接入。"
    />
  );
}
