/**
 * Inline i18n strings for ipad-pos cashier variant.
 * DO NOT touch web/messages/zh-CN.json or en.json — those are owned by other agents.
 */

export type IpadPosLocale = 'zh-CN' | 'en';

const messages = {
  'zh-CN': {
    title: 'POS 收银台',
    subtitle: '大按钮 · 触摸优先',
    docType: {
      consume: '消费',
      topup: '充值',
      open_card: '开卡',
      times_card_sale: '次卡',
    },
    services: {
      searchPlaceholder: '搜索服务…',
      empty: '没有匹配的服务',
      category: {
        all: '全部',
        haircut: '剪发',
        color: '染发',
        perm: '烫发',
        spa: 'SPA',
        nail: '美甲',
        other: '其他',
      },
    },
    cart: {
      title: '购物车',
      empty: '点击左侧服务开始添加',
      remove: '删除',
      pickEmployee: '指定员工',
    },
    customer: {
      title: '顾客',
      walkin: '散客',
      searchPlaceholder: '搜索姓名 / 手机号…',
      empty: '未找到顾客',
      clear: '清除',
      balance: '卡金',
      timesCard: '次卡',
      timesUnit: '次',
      lastVisit: '上次到访',
    },
    pay: {
      label: '收款',
      empty: '请先添加服务',
    },
    summary: {
      items: '项目',
      total: '合计',
    },
    clockQr: '打卡 QR',
    receipt: '收据',
  },
  en: {
    title: 'POS Cashier',
    subtitle: 'Big buttons · Touch-first',
    docType: {
      consume: 'Consume',
      topup: 'Top-up',
      open_card: 'Open Card',
      times_card_sale: 'Times',
    },
    services: {
      searchPlaceholder: 'Search service…',
      empty: 'No services found',
      category: {
        all: 'All',
        haircut: 'Cut',
        color: 'Color',
        perm: 'Perm',
        spa: 'Spa',
        nail: 'Nail',
        other: 'Other',
      },
    },
    cart: {
      title: 'Cart',
      empty: 'Tap a service to add',
      remove: 'Remove',
      pickEmployee: 'Pick Staff',
    },
    customer: {
      title: 'Customer',
      walkin: 'Walk-in',
      searchPlaceholder: 'Name / mobile…',
      empty: 'No customer found',
      clear: 'Clear',
      balance: 'Balance',
      timesCard: 'Times',
      timesUnit: 'left',
      lastVisit: 'Last visit',
    },
    pay: {
      label: 'Pay Now',
      empty: 'Add services first',
    },
    summary: {
      items: 'items',
      total: 'Total',
    },
    clockQr: 'Clock QR',
    receipt: 'Receipt',
  },
} as const;

export interface IpadPosMessages {
  title: string;
  subtitle: string;
  docType: {
    consume: string;
    topup: string;
    open_card: string;
    times_card_sale: string;
  };
  services: {
    searchPlaceholder: string;
    empty: string;
    category: {
      all: string;
      haircut: string;
      color: string;
      perm: string;
      spa: string;
      nail: string;
      other: string;
    };
  };
  cart: {
    title: string;
    empty: string;
    remove: string;
    pickEmployee: string;
  };
  customer: {
    title: string;
    walkin: string;
    searchPlaceholder: string;
    empty: string;
    clear: string;
    balance: string;
    timesCard: string;
    timesUnit: string;
    lastVisit: string;
  };
  pay: {
    label: string;
    empty: string;
  };
  summary: {
    items: string;
    total: string;
  };
  clockQr: string;
  receipt: string;
}

export function getMsg(locale: IpadPosLocale): IpadPosMessages {
  return messages[locale] ?? messages['en'];
}
