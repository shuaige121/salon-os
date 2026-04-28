/**
 * Inline i18n for cmd-palette cashier variant.
 * DO NOT touch web/messages/zh-CN.json or en.json.
 */

export type CmdPaletteLocale = 'zh-CN' | 'en';

const messages = {
  'zh-CN': {
    title: '命令收银台',
    subtitle: 'Cmd+K 一切 · 键盘驱动',
    shortcutHint: '按',
    shortcutOpen: '打开命令面板',
    placeholder: '搜索服务、顾客或操作…',
    sections: {
      services: '服务项目',
      customers: '顾客',
      actions: '操作',
      cart: '购物车',
    },
    actions: {
      pay: '收款结账',
      payHint: 'Enter',
      clearCart: '清空购物车',
      clearCartHint: 'Ctrl+D',
      walkin: '散客收款',
      walkinHint: 'Ctrl+W',
      clockQr: '打卡 QR',
      clockQrHint: 'Ctrl+Q',
      receipt: '查看收据',
      receiptHint: 'Ctrl+R',
      switchConsume: '切换 — 消费',
      switchTopup: '切换 — 充值',
      switchOpenCard: '切换 — 开卡',
      switchTimesCard: '切换 — 次卡',
    },
    cart: {
      empty: '购物车为空',
      remove: '移除',
      qty: '数量',
    },
    customer: {
      walkin: '散客',
      balance: '卡金',
      timesCard: '次卡',
      clear: '清除顾客',
    },
    docType: {
      consume: '消费',
      topup: '充值',
      open_card: '开卡',
      times_card_sale: '次卡',
    },
    pay: {
      label: '收款',
      empty: '请先添加服务',
    },
    summary: {
      items: '项',
      total: '合计',
    },
    noResults: '未找到匹配结果',
    clockQr: '打卡 QR',
    receipt: '收据',
    close: '关闭',
    esc: 'ESC 关闭',
  },
  en: {
    title: 'Cmd Cashier',
    subtitle: 'Cmd+K everything · Keyboard-driven',
    shortcutHint: 'Press',
    shortcutOpen: 'to open command palette',
    placeholder: 'Search services, customers, or actions…',
    sections: {
      services: 'Services',
      customers: 'Customers',
      actions: 'Actions',
      cart: 'Cart',
    },
    actions: {
      pay: 'Checkout & Pay',
      payHint: 'Enter',
      clearCart: 'Clear Cart',
      clearCartHint: 'Ctrl+D',
      walkin: 'Walk-in Customer',
      walkinHint: 'Ctrl+W',
      clockQr: 'Clock QR',
      clockQrHint: 'Ctrl+Q',
      receipt: 'View Receipt',
      receiptHint: 'Ctrl+R',
      switchConsume: 'Switch — Consume',
      switchTopup: 'Switch — Top-up',
      switchOpenCard: 'Switch — Open Card',
      switchTimesCard: 'Switch — Times Card',
    },
    cart: {
      empty: 'Cart is empty',
      remove: 'Remove',
      qty: 'qty',
    },
    customer: {
      walkin: 'Walk-in',
      balance: 'Balance',
      timesCard: 'Times',
      clear: 'Clear customer',
    },
    docType: {
      consume: 'Consume',
      topup: 'Top-up',
      open_card: 'Open Card',
      times_card_sale: 'Times',
    },
    pay: {
      label: 'Pay',
      empty: 'Add services first',
    },
    summary: {
      items: 'items',
      total: 'Total',
    },
    noResults: 'No results found',
    clockQr: 'Clock QR',
    receipt: 'Receipt',
    close: 'Close',
    esc: 'ESC to close',
  },
} as const;

export interface CmdPaletteMessages {
  title: string;
  subtitle: string;
  shortcutHint: string;
  shortcutOpen: string;
  placeholder: string;
  sections: {
    services: string;
    customers: string;
    actions: string;
    cart: string;
  };
  actions: {
    pay: string;
    payHint: string;
    clearCart: string;
    clearCartHint: string;
    walkin: string;
    walkinHint: string;
    clockQr: string;
    clockQrHint: string;
    receipt: string;
    receiptHint: string;
    switchConsume: string;
    switchTopup: string;
    switchOpenCard: string;
    switchTimesCard: string;
  };
  cart: {
    empty: string;
    remove: string;
    qty: string;
  };
  customer: {
    walkin: string;
    balance: string;
    timesCard: string;
    clear: string;
  };
  docType: {
    consume: string;
    topup: string;
    open_card: string;
    times_card_sale: string;
  };
  pay: {
    label: string;
    empty: string;
  };
  summary: {
    items: string;
    total: string;
  };
  noResults: string;
  clockQr: string;
  receipt: string;
  close: string;
  esc: string;
}

export function getMsg(locale: CmdPaletteLocale): CmdPaletteMessages {
  return messages[locale] ?? messages['en'];
}
