'use client';

import { CashierUnavailable } from '@/components/cashier/cashier-unavailable';

export function GiftRedeemForm() {
  return (
    <CashierUnavailable
      title="礼品核销表单未启用"
      note="此组件已停止使用 fixture 查询；等待真实礼品核销接口接入。"
    />
  );
}
