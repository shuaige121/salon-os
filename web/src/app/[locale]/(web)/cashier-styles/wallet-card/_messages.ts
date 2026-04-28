/**
 * Inline i18n for wallet-card page.
 * 绝对不动 web/messages/zh-CN.json 和 en.json — isolated here.
 */

export type WalletLocale = 'zh-CN' | 'en';

export const ZH: Record<string, string> = {
  // header
  storeName: 'Dan Hana',
  storeAddress: 'Chinatown · 牛车水',
  // doc type
  docConsume: '消费',
  docTopup: '充值',
  docOpenCard: '开卡',
  docTimesCard: '次卡',
  // customer card
  walkin: '散客',
  walkinSub: '无会员卡',
  balance: '卡余额',
  timesLeft: '次卡余次',
  lastVisit: '上次到店',
  searchPlaceholder: '搜索客户姓名 / 手机号',
  searchEmpty: '未找到',
  tapToSearch: '点此搜索客户',
  // cart
  cartEmpty: '暂无项目，点击下方添加',
  cartClear: '清空',
  itemQty: '×',
  removeItem: '移除',
  assignStaff: '指定技师',
  // service bottom sheet
  addService: '添加服务',
  svcAll: '全部',
  svcHaircut: '剪发',
  svcColor: '染发',
  svcPerm: '烫发',
  svcSpa: 'SPA',
  svcNail: '美甲',
  svcOther: '其他',
  svcSearch: '搜索服务...',
  // totals
  subtotal: '小计',
  gst: 'GST',
  grandTotal: '合计',
  // payment
  pay: '收款',
  payDisabled: '添加服务后收款',
  // status
  cartUpdated: '已更新',
  paymentDone: '收款成功',
  // actions
  close: '关闭',
  confirm: '确认',
  cancel: '取消',
};

export const EN: Record<string, string> = {
  storeName: 'Dan Hana',
  storeAddress: 'Chinatown',
  docConsume: 'Consume',
  docTopup: 'Top-up',
  docOpenCard: 'Open Card',
  docTimesCard: 'Times Card',
  walkin: 'Walk-in',
  walkinSub: 'No membership',
  balance: 'Balance',
  timesLeft: 'Times Left',
  lastVisit: 'Last Visit',
  searchPlaceholder: 'Search name / mobile',
  searchEmpty: 'Not found',
  tapToSearch: 'Tap to search customer',
  cartEmpty: 'No items yet — tap below to add',
  cartClear: 'Clear',
  itemQty: '×',
  removeItem: 'Remove',
  assignStaff: 'Assign Staff',
  addService: 'Add Service',
  svcAll: 'All',
  svcHaircut: 'Cut',
  svcColor: 'Colour',
  svcPerm: 'Perm',
  svcSpa: 'Spa',
  svcNail: 'Nail',
  svcOther: 'Other',
  svcSearch: 'Search services...',
  subtotal: 'Subtotal',
  gst: 'GST',
  grandTotal: 'Total',
  pay: 'Pay',
  payDisabled: 'Add services to pay',
  cartUpdated: 'Updated',
  paymentDone: 'Payment confirmed',
  close: 'Close',
  confirm: 'Confirm',
  cancel: 'Cancel',
};

export type MsgKey = keyof typeof ZH;

export function msg(locale: WalletLocale, key: MsgKey): string {
  const map = locale === 'zh-CN' ? ZH : EN;
  return map[key] ?? key;
}
