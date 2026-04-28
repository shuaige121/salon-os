/**
 * Inline i18n for /cashier-styles/minimal-claude.
 * Editorial-magazine variant. Strictly local — never touches
 * web/messages/zh-CN.json or en.json.
 */

export const ZH = {
  // masthead
  masthead: '收银',
  edition: '今日刊',
  issueNo: '第',
  issueSuffix: '期',
  // doc kinds
  docConsume: '消费',
  docTopup: '充值',
  docOpenCard: '开卡',
  docTimesCard: '次卡',
  // sections
  secMenu: '菜单',
  secOrder: '订单',
  secGuest: '客人',
  // search
  search: '搜索',
  searchSvc: '搜索项目 / Service',
  searchCust: '手机或姓名',
  // states
  empty: '空',
  emptyHint: '从菜单选择项目',
  walkin: '散客',
  unassigned: '未指定',
  // labels
  balance: '卡金',
  timesLeft: '次卡',
  lastVisit: '末次',
  qty: '数',
  staff: '技师',
  unit: '单价',
  total: '合计',
  net: '净额',
  gst: 'GST',
  // categories
  catAll: '全部',
  catHaircut: '剪发',
  catColor: '染发',
  catPerm: '烫发',
  catSpa: 'SPA',
  catNail: '美甲',
  catOther: '其他',
  // actions
  clear: '清空',
  remove: '删',
  pay: '收款',
  assign: '指定',
  walkinBtn: '散客模式',
  newCustomer: '新客户',
  // headlines
  headline: '一刻',
  subhead: '在沉静中完成每一笔交易',
  caption: '仅此一笔 · 此刻',
  // footer / status
  ready: '就绪',
  cartUpdated: '已加入',
  paid: '已收款',
  // doc-line decorative
  byline: '台号 01 · Dan Hana',
  // payment summary
  grandTotal: '应收',
  pieces: '项',
  // empty cart drama
  beginHere: '从此开始',
  beginHelp: '选择服务项 · 添加技师 · 收款',
} as const;

export const EN: Record<keyof typeof ZH, string> = {
  masthead: 'CASHIER',
  edition: 'Today',
  issueNo: 'No.',
  issueSuffix: '',
  docConsume: 'Consume',
  docTopup: 'Top-up',
  docOpenCard: 'Open Card',
  docTimesCard: 'Times Card',
  secMenu: 'MENU',
  secOrder: 'ORDER',
  secGuest: 'GUEST',
  search: 'Search',
  searchSvc: 'Search service',
  searchCust: 'Phone or name',
  empty: 'Empty',
  emptyHint: 'Pick a service from the menu',
  walkin: 'Walk-in',
  unassigned: 'Unassigned',
  balance: 'Balance',
  timesLeft: 'Times',
  lastVisit: 'Last visit',
  qty: 'Qty',
  staff: 'Staff',
  unit: 'Unit',
  total: 'Total',
  net: 'Net',
  gst: 'GST',
  catAll: 'All',
  catHaircut: 'Cut',
  catColor: 'Colour',
  catPerm: 'Perm',
  catSpa: 'Spa',
  catNail: 'Nail',
  catOther: 'Other',
  clear: 'Clear',
  remove: 'Remove',
  pay: 'Take payment',
  assign: 'Assign',
  walkinBtn: 'Walk-in',
  newCustomer: 'New customer',
  headline: 'A Single Moment',
  subhead: 'Every transaction, finished in silence.',
  caption: 'One ticket — one breath.',
  ready: 'Ready',
  cartUpdated: 'Added',
  paid: 'Settled',
  byline: 'Lane 01 · Dan Hana',
  grandTotal: 'Total due',
  pieces: 'items',
  beginHere: 'Begin here',
  beginHelp: 'Pick services. Assign stylist. Take payment.',
};

export type MsgKey = keyof typeof ZH;

export function getMsg(locale: 'zh-CN' | 'en', key: MsgKey): string {
  const map = locale === 'zh-CN' ? ZH : EN;
  return map[key] ?? (key as string);
}
