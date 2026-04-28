'use client';

import { CashierUnavailable } from '@/components/cashier/cashier-unavailable';

export function ApplyDiscountClient({ locale: _locale }: { locale: 'zh-CN' | 'en' }) {
  return (
    <CashierUnavailable
      title="折扣申请尚未接入当前收银单"
      note="原页面使用固定 demo 金额。正式流程需要从当前 POS cart/order 带入金额、员工、门店和审批结果，再写回订单折扣。"
    />
  );
}
