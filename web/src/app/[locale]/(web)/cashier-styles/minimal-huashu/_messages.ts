/**
 * Inline i18n for minimal-huashu cashier variant.
 * Huashu-Design 流派：18 · Kenya Hara《空的设计》——东方禅意极简。
 *
 * 严格不动 web/messages/zh-CN.json / en.json，所有字串本路径自闭。
 */

export type MinimalHuashuLocale = 'zh-CN' | 'en';

export interface MinimalHuashuMessages {
  title: string;
  storeName: string;
  columns: {
    customer: string;
    doc: string;
    services: string;
  };
  docType: {
    consume: string;
    topup: string;
    open_card: string;
    times_card_sale: string;
  };
  customer: {
    walkin: string;
    empty: string;
    pick: string;
    balance: string;
    timesCard: string;
    timesUnit: string;
    lastVisit: string;
    tags: string;
    clear: string;
    searchPlaceholder: string;
  };
  cart: {
    empty: string;
    total: string;
    remove: string;
    pickEmployee: string;
    qty: string;
  };
  services: {
    heading: string;
    categories: {
      haircut: string;
      color: string;
      perm: string;
      spa: string;
      nail: string;
      other: string;
    };
  };
  steps: {
    one: string;
    two: string;
    three: string;
    four: string;
    five: string;
  };
  actions: {
    pay: string;
    paySeal: string;
    payEmpty: string;
    clockQr: string;
    receipt: string;
  };
}

const messages: Record<MinimalHuashuLocale, MinimalHuashuMessages> = {
  'zh-CN': {
    title: '空·收银',
    storeName: 'Dan Hana · Chinatown',
    columns: {
      customer: '顾　客',
      doc: '单　据',
      services: '服务索引',
    },
    docType: {
      consume: '消　费',
      topup: '充　值',
      open_card: '开　卡',
      times_card_sale: '次　卡',
    },
    customer: {
      walkin: '散　客',
      empty: '尚未指定',
      pick: '请选顾客',
      balance: '卡　金',
      timesCard: '次　卡',
      timesUnit: '次',
      lastVisit: '上　次',
      tags: '类　别',
      clear: '撤　回',
      searchPlaceholder: '名 · 手机号',
    },
    cart: {
      empty: '此处尚虚——请于右侧索引中拈取一项',
      total: '合　计',
      remove: '撤',
      pickEmployee: '——',
      qty: '×',
    },
    services: {
      heading: '服务索引',
      categories: {
        haircut: '剪 · CUT',
        color: '染 · COLOUR',
        perm: '烫 · PERM',
        spa: '护 · CARE',
        nail: '甲 · NAIL',
        other: '余 · MISC',
      },
    },
    steps: {
      one: '选　客',
      two: '添　项',
      three: '合　计',
      four: '收　款',
      five: '票　据',
    },
    actions: {
      pay: '收　款',
      paySeal: '印',
      payEmpty: '请先添项',
      clockQr: '打　卡',
      receipt: '票　据',
    },
  },
  en: {
    title: 'Kū · Cashier',
    storeName: 'Dan Hana · Chinatown',
    columns: {
      customer: 'Customer',
      doc: 'Slip',
      services: 'Services',
    },
    docType: {
      consume: 'Consume',
      topup: 'Top-up',
      open_card: 'Open Card',
      times_card_sale: 'Times',
    },
    customer: {
      walkin: 'Walk-in',
      empty: 'unspecified',
      pick: 'pick a customer',
      balance: 'Balance',
      timesCard: 'Times',
      timesUnit: 'left',
      lastVisit: 'Last',
      tags: 'Tag',
      clear: 'clear',
      searchPlaceholder: 'name · mobile',
    },
    cart: {
      empty: 'Empty here — pick from the index on the right.',
      total: 'Total',
      remove: 'remove',
      pickEmployee: '—',
      qty: '×',
    },
    services: {
      heading: 'Service Index',
      categories: {
        haircut: 'Cut',
        color: 'Colour',
        perm: 'Perm',
        spa: 'Care',
        nail: 'Nail',
        other: 'Misc',
      },
    },
    steps: {
      one: 'Pick',
      two: 'Add',
      three: 'Total',
      four: 'Pay',
      five: 'Slip',
    },
    actions: {
      pay: 'Pay',
      paySeal: 'seal',
      payEmpty: 'Add services first',
      clockQr: 'Clock',
      receipt: 'Slip',
    },
  },
};

export function getMsg(locale: MinimalHuashuLocale): MinimalHuashuMessages {
  return messages[locale] ?? messages['en'];
}
