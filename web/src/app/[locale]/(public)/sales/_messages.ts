/**
 * Local i18n bag for the /sales marketing landing page.
 *
 * Why local? STRATEGY constraint: do NOT touch the main messages json files.
 * The marketing page reads from this map directly via a small `pick(locale)`
 * helper instead of next-intl's `useTranslations`, so the bundled
 * `messages/{zh-CN,en}.json` stay 100 % focused on the operational app.
 *
 * Source of truth for prices / claims: docs/sales/STRATEGY.md.
 * Do not promote any feature still flagged ⏸ in docs/PROGRESS.md.
 */

export type SalesLocale = 'zh-CN' | 'en';

export const WHATSAPP_NUMBER = '+65 9296 2667';
export const WHATSAPP_LINK_BASE = 'https://wa.me/6592962667';
export const WHATSAPP_LINK_INTRO_ZH = `${WHATSAPP_LINK_BASE}?text=Hi%20Joe%2C%20%E6%88%91%E6%83%B3%E4%BA%86%E8%A7%A3%20Salon%20OS`;
export const WHATSAPP_LINK_INTRO_EN = `${WHATSAPP_LINK_BASE}?text=Hi%20Joe%2C%20I%27d%20like%20to%20know%20more%20about%20Salon%20OS`;

export type Tier = {
  id: 'lite' | 'pro' | 'chain';
  name: string;
  badge?: string;
  priceMonthly: string;
  priceMonthlyAnnualPaid: string;
  unit: string;
  blurb: string;
  features: string[];
  cta: string;
  highlight: boolean;
};

export type FaqItem = { q: string; a: string };

export type CompetitorRow = {
  name: string;
  starter: string;
  mid: string;
  high: string;
  sgCompliance: string;
  cn: string;
  sgSupport: string;
  multistore: string;
};

export type Messages = {
  meta: {
    title: string;
    description: string;
    keywords: string[];
    ogAlt: string;
  };
  nav: {
    features: string;
    pricing: string;
    compare: string;
    faq: string;
    cta: string;
  };
  hero: {
    eyebrow: string;
    title: string;
    titleAccent: string;
    sub: string;
    cta: string;
    secondary: string;
    proof: string;
    bullets: string[];
  };
  pain: {
    title: string;
    sub: string;
    oldCol: { title: string; bullets: string[] };
    newCol: { title: string; bullets: string[] };
  };
  features: {
    title: string;
    sub: string;
    items: { title: string; body: string }[];
  };
  pricing: {
    title: string;
    sub: string;
    annualNote: string;
    promo: string;
    tiers: Tier[];
    addonNote: string;
  };
  compare: {
    title: string;
    sub: string;
    note: string;
    columns: {
      brand: string;
      starter: string;
      mid: string;
      high: string;
      sgCompliance: string;
      cn: string;
      sgSupport: string;
      multistore: string;
    };
    rows: CompetitorRow[];
    yes: string;
    no: string;
  };
  caseStudy: {
    eyebrow: string;
    title: string;
    body: string;
    metrics: { label: string; before: string; after: string }[];
    disclaimer: string;
  };
  faq: { title: string; sub: string; items: FaqItem[] };
  cta: {
    title: string;
    body: string;
    primary: string;
    secondary: string;
    waLabel: string;
  };
  footer: {
    tagline: string;
    contact: string;
    rights: string;
    progressNote: string;
  };
};

const zhCN: Messages = {
  meta: {
    title: 'Salon OS · 新加坡美业自建 SaaS · 17 店实战 / 售卖给同行',
    description:
      '17 店连锁老板 Joe 自建的 SG 美业 SaaS。GST F5 / IR8A / CPF 2026 rate 原生算，做账从 3 天压到 30 分钟。替代 mrrjvip / Vagaro / Boulevard。WhatsApp +65 9296 2667。',
    keywords: [
      'salon software singapore',
      'hair salon POS singapore',
      '美业 SaaS 新加坡',
      '美业 POS 新加坡',
      '美容院软件',
      '美甲店软件',
      'mrrj 替代',
      'mrrjvip 替代',
      '茂日 替代',
      'GST F5 软件',
      'IR8A 软件',
      'CPF 软件 SG',
      'salon POS Singapore',
      '美业管理系统'
    ],
    ogAlt: 'Salon OS · 新加坡美业自建 SaaS · 17 店实战'
  },
  nav: {
    features: '功能',
    pricing: '价格',
    compare: '对比',
    faq: 'FAQ',
    cta: 'WhatsApp Joe'
  },
  hero: {
    eyebrow: '新加坡美业 SaaS · 老板自建',
    title: '做账从 3 天压到 30 分钟',
    titleAccent: '17 店老板自己写的，不是 VC 烧出来的',
    sub: '我是 Joe，在新加坡做美业连锁 17 间店、5 个品牌。用了 5 年 mrrj —— 凌晨 2 点白屏、IR8A 年底全员手敲、GST F5 季度手工拆。受够了，自己写一套 Salon OS。现在外销给同行。',
    cta: 'WhatsApp 我聊一下',
    secondary: '看价格',
    proof: '17 店每日真实数据在跑 · Customer 0 = Joe 本人',
    bullets: [
      'GST F5 一键导 IRAS .xml',
      'CPF / SDL / FWL 2026 新 rate 自动算',
      'iPhone SE 起跑 PWA · 30 秒开单',
      'Cloudflare SG 边缘 · 数据不出境'
    ]
  },
  pain: {
    title: '这些场景熟悉吗？',
    sub: '中国软件 vs SG 本地原生',
    oldCol: {
      title: '老 mrrj / 美客 / 博卡',
      bullets: [
        '凌晨 2 点开 POS 一片白屏',
        'UI 还是 2015 微信小程序风',
        '繁简混杂 · 英文菜单机翻',
        '客服在深圳 · SGT 晚上 6 点后没人',
        'GST F5 季度财务手工拆',
        'IR8A 年底全员手敲 · 2 周加班',
        '数据导出找客服 · 报价 RMB 算',
        '服务器在阿里云 · PDPA 灰色地带',
        '员工手机点不动 · 必须店里开 PC'
      ]
    },
    newCol: {
      title: 'Salon OS · SG 原生',
      bullets: [
        'Tailwind 4 · iOS PWA · 200ms 响应',
        '简体 / English 一键切（ms / ta 在 roadmap）',
        'Joe + SG 团队 · WhatsApp 4-12h SLA',
        'GST F5 .xml 一键导 · IR8A AIS 一键直传',
        'CSV / SQL dump 自助导 · 不收一分钱',
        'Cloudflare SG 边缘 · 备份 R2 SG region',
        'iPhone SE 起跑流畅 · 店外也开得了单'
      ]
    }
  },
  features: {
    title: '6 大核心模块',
    sub: '不是给美国人用的、是给 SG 美业老板用的',
    items: [
      {
        title: 'POS 收银',
        body: '30 秒开单 · 卡金 / 次卡 / 储值一键核销 · PayNow / 信用卡 / NETS / 现金都收 · ≥ S$1000 大单双签 + bank slip 上传留底'
      },
      {
        title: '会员 + 卡金',
        body: '合同负债逐月对账归零 · 35,000 张老卡完整迁不漏 · 客户扫码自查余额，不用建账号 · 月底对账差额 S$ 0'
      },
      {
        title: '员工 + 排班 + 打卡',
        body: 'QR + GPS 双重打卡 · 员工 PWA 自查提成 / 薪水 / 排班 · 18 栏 payslip 符合 SG Employment Act · 店长省 30 个微信问"我这月多少钱"'
      },
      {
        title: '报表',
        body: '日结 / 月结 / 现金流 / 卡金负债 / 提成对账 · 全从 journal_postings 推算 · 老板手机随时看 · 不用等会计'
      },
      {
        title: 'SG 合规原生',
        body: 'GST F5 一键导 .xml 给 IRAS · CPF 2026 新 rate / SDL 0.25% / FWL 按 tier 自动算 · IR8A AIS 直传（roadmap Q3 全自动）'
      },
      {
        title: 'WhatsApp 通知',
        body: 'Meta Cloud API · 收据 / 预约提醒 / 投诉公开表单自动推 · 员工经系统聊客户、号码隐藏不外漏 · 投诉 24h SLA'
      }
    ]
  },
  pricing: {
    title: '价格 · SGD · GST 另算',
    sub: '启动期前 50 客户 · 首 3 月半价 · 数据迁移免费 · 30 天无理由全退',
    annualNote: '下方为年付价 · 月付加约 25%',
    promo: '启动期：前 50 家首 3 月 50% off + 数据迁移免费',
    tiers: [
      {
        id: 'lite',
        name: 'Lite',
        priceMonthly: 'S$ 88',
        priceMonthlyAnnualPaid: 'S$ 88/月（年付）',
        unit: '/月',
        blurb: '新开 1-2 间店 · 员工 ≤ 8 人',
        features: [
          'POS 收银 + 卡金核销',
          '会员 / 次卡 / 储值',
          'QR + GPS 打卡 + 排班',
          '基础提成结算',
          '5 张核心报表',
          'GST F5 一键导 IRAS',
          'WhatsApp 100 条/月',
          '邮件客服 48h SLA'
        ],
        cta: 'WhatsApp 试 Lite',
        highlight: false
      },
      {
        id: 'pro',
        name: 'Pro',
        badge: '最多人用',
        priceMonthly: 'S$ 248',
        priceMonthlyAnnualPaid: 'S$ 248/月（年付）',
        unit: '/月',
        blurb: '3 店内连锁 · 员工 ≤ 25 人',
        features: [
          'Lite 全套',
          '自定义提成规则（按项目/卡金/产品）',
          '全套 25 张报表',
          'IR8A / CPF / SDL 月报',
          '投诉公开表单 + 自动分派',
          '多店切换 + 跨店调拨',
          '≥ S$1000 大单双签 + bank slip',
          'WhatsApp 1000 条/月',
          'WhatsApp 客服 12h SLA',
          '远程 onboarding 2 小时（员工 3 小时上手）'
        ],
        cta: 'WhatsApp 试 Pro',
        highlight: true
      },
      {
        id: 'chain',
        name: 'Chain',
        priceMonthly: 'S$ 588 起',
        priceMonthlyAnnualPaid: 'S$ 588 起 · quote',
        unit: '/月',
        blurb: '4 店起 · 门店 / 员工无上限',
        features: [
          'Pro 全套',
          '门店 / 员工无上限',
          '跨店分润 + 中央仓库存',
          '自定义看板',
          'WhatsApp 不限量',
          'WhatsApp 客服 4h SLA · 专属群',
          '半日上门 onboarding',
          '自定义报表开发优先',
          'API 开放（roadmap Q3）'
        ],
        cta: 'WhatsApp Joe 报价',
        highlight: false
      }
    ],
    addonNote:
      'Add-on（按需另算）：上门培训 / 自定义报表 / WhatsApp Cloud API 注册代办 / 老 mrrj 数据归档 R2。'
  },
  compare: {
    title: '同行价 vs Salon OS',
    sub: '按各家 2026 官网公开价 · USD 1 = SGD 1.35 折算',
    note: '* 列出的是基础档单价。Vagaro / Booksy 加完 SMS / Forms / Marketing 等 add-on，实际持有成本通常翻 1.5-2 倍。Salon OS 一档全包（onboarding 除外）。',
    columns: {
      brand: '厂商',
      starter: '入门',
      mid: '中档',
      high: '高档',
      sgCompliance: 'SG 合规',
      cn: '中文',
      sgSupport: 'SG 客服',
      multistore: '多店'
    },
    rows: [
      {
        name: 'Salon OS',
        starter: 'S$ 88',
        mid: 'S$ 248',
        high: 'S$ 588+',
        sgCompliance: 'yes',
        cn: 'yes',
        sgSupport: 'yes',
        multistore: 'yes'
      },
      {
        name: 'Vagaro',
        starter: '~S$ 40 (1 人)',
        mid: '~S$ 95 + add-on',
        high: '~S$ 200+',
        sgCompliance: 'no',
        cn: 'no',
        sgSupport: 'no',
        multistore: 'partial'
      },
      {
        name: 'Boulevard',
        starter: 'S$ 213+',
        mid: '—',
        high: 'quote',
        sgCompliance: 'no',
        cn: 'no',
        sgSupport: 'no',
        multistore: 'yes'
      },
      {
        name: 'Booksy',
        starter: '~S$ 40',
        mid: '~S$ 105',
        high: 'quote',
        sgCompliance: 'no',
        cn: 'no',
        sgSupport: 'no',
        multistore: 'partial'
      },
      {
        name: 'Phorest',
        starter: 'S$ 130+ quote',
        mid: 'quote',
        high: 'quote',
        sgCompliance: 'no',
        cn: 'no',
        sgSupport: 'no',
        multistore: 'yes'
      },
      {
        name: 'Mindbody',
        starter: '~S$ 175+',
        mid: 'quote',
        high: 'quote',
        sgCompliance: 'no',
        cn: 'no',
        sgSupport: 'no',
        multistore: 'yes'
      },
      {
        name: 'mrrj 茂日',
        starter: '~S$ 60',
        mid: '~S$ 150',
        high: '~S$ 400',
        sgCompliance: 'no',
        cn: 'yes',
        sgSupport: 'no',
        multistore: 'yes'
      }
    ],
    yes: '✓',
    no: '—'
  },
  caseStudy: {
    eyebrow: '客户案例',
    title: '某 SG 美业连锁 · 17 店 cutover 实战',
    body: 'SG 本地 5 品牌 · 17 间店 · 38+ 员工 · 35,000+ 会员 · 卡金合同负债 S$ 2.5M。从 mrrjvip 迁到 Salon OS，2 周 dual-run、零数据丢失，当月做账时间从 3 天降到 30 分钟。',
    metrics: [
      { label: '月度做账时间', before: '3 天', after: '30 分钟' },
      { label: 'IR8A 年终', before: '2 周手敲', after: '1 键 AIS 导出' },
      { label: '卡金对账误差', before: 'S$ 8000+/月', after: 'S$ 0' },
      { label: '客服平均响应', before: '12h 跨时区', after: '4h SGT' }
    ],
    disclaimer: '* 客户名按 NDA 化名 · 真实店名可签 NDA 后看 + 安排电话 reference。'
  },
  faq: {
    title: 'FAQ',
    sub: '老板们 demo 时问最多的 10 个问题',
    items: [
      {
        q: '我现在 mrrj 用得好好的，为什么换？',
        a: '问您一句 —— IR8A 年底还是全员手敲？GST F5 季度还是会计手工拆？算笔账：3 间店 × 8 小时/月 × 12 月 × 时薪 ≈ 一年订阅费的 3 倍。多出来的时间够开第 4 间店。'
      },
      {
        q: 'S$ 248/月会不会贵？',
        a: 'Pro 档 S$ 248 ≈ 一个 stylist 一天提成。一年追回的卡金对账差额（大概 S$ 8k×12 = S$ 96k）+ GST F5 漏报一次罚款省下的钱，远超 S$ 3000。Vagaro / Boulevard 同档加完 add-on 一般更贵。'
      },
      {
        q: '数据迁移会丢吗？',
        a: 'dual-run（新旧系统并行 2-4 周）· 每天跑对账 script · 老板拍板才 cutover。Joe 自己 17 店刚 cutover 完，零数据丢失，35,000 张老卡 + S$ 2.5M 卡金负债全数搬过来。'
      },
      {
        q: '员工不会用怎么办？',
        a: 'UI 1:1 复刻 mrrj 关键流程（开单 / 卡金核销）· 按钮位置不变。Pro 含 2 小时远程培训 + 3 段员工常见问题录屏。实际店员平均 3 小时上手。'
      },
      {
        q: 'Cloudflare 万一挂了？',
        a: 'CF 99.99% SLA · 比国内阿里云高一个量级。每日 SQL dump 自动备份到 R2 SG region · 您随时拉全量走人，我们不锁您一行字段。'
      },
      {
        q: '合同要锁我多久？',
        a: '不锁。月付随时停（提前 30 天书面）· 年付加 9% 折扣换承诺 · 30 天无理由全退（年付按月退）。'
      },
      {
        q: '我连锁 8 店、你做得动？',
        a: 'Joe 自己 17 店刚 cutover 完，Customer 0 就是我自己。Chain 档专为多店设计：跨店调拨 / 中央仓库存 / 跨店分润 / 4h WhatsApp SLA + 专属群。'
      },
      {
        q: 'WhatsApp 接 Meta 麻烦不？',
        a: '我们帮您注册 Business Suite + 报模板 + 跟 Meta 审核全流程，您只签个授权。一次性 S$ 480 add-on，搞定。'
      },
      {
        q: '数据存哪？PDPA 怎么算？',
        a: '所有数据存 Cloudflare SG 边缘节点 · 备份在 R2 SG region · 数据不出境。合同终止 30 天内全量 SQL dump + CSV 交付，字段不加密锁。'
      },
      {
        q: '可以先试一下吗？',
        a: '可以。30 分钟 demo 后开 7 天 sandbox tenant，导您 1 间店一部分真实数据，让 1-2 个店长点点看。觉得 OK 再签合同。'
      }
    ]
  },
  cta: {
    title: '直接 WhatsApp 我',
    body: '我是 Joe，SG 美业 17 店老板。不卖货、先认识。一般 30 秒内回，不走客服。',
    primary: 'WhatsApp +65 9296 2667',
    secondary: '看价格',
    waLabel: 'Hi Joe, 我想了解 Salon OS'
  },
  footer: {
    tagline: 'Salon OS · 新加坡美业自建 SaaS · Built by Joe',
    contact: 'WhatsApp +65 9296 2667 · Singapore',
    rights: '© 2026 Salon OS · All rights reserved',
    progressNote:
      '* 部分功能（WebAuthn 生物识别登录、IR8A AIS 直传全自动、公开 API）按 roadmap 滚动上线，签约时以合同附件最新版为准。详见 docs/PROGRESS.md。'
  }
};

const en: Messages = {
  meta: {
    title: 'Salon OS · Singapore Salon SaaS · Built by 17-shop Owner Joe / Now Selling to Peers',
    description:
      'Singapore salon SaaS built by Joe, a 17-shop owner. Native GST F5, IR8A AIS upload, CPF/SDL/FWL 2026 rates. Cuts monthly close from 3 days to 30 minutes. Replaces mrrjvip / Vagaro / Boulevard. WhatsApp +65 9296 2667.',
    keywords: [
      'salon software singapore',
      'hair salon POS singapore',
      'salon SaaS singapore',
      'beauty salon software SG',
      'nail salon software singapore',
      'mrrjvip alternative',
      'mrrj alternative singapore',
      'GST F5 software',
      'IR8A AIS software',
      'CPF software singapore',
      'salon POS singapore',
      'salon management system singapore',
      'singapore salon booking software'
    ],
    ogAlt: 'Salon OS · Singapore salon SaaS · 17 shops live'
  },
  nav: {
    features: 'Features',
    pricing: 'Pricing',
    compare: 'Compare',
    faq: 'FAQ',
    cta: 'WhatsApp Joe'
  },
  hero: {
    eyebrow: 'SG salon SaaS · built by an actual salon owner',
    title: 'Cut bookkeeping from 3 days to 30 minutes',
    titleAccent: 'Written by a 17-shop owner. Not VC-funded slop.',
    sub: "I'm Joe — I run 17 salons across 5 brands in Singapore. Five years of mrrj — 2am white screens, IR8A typed by hand, quarterly GST F5 split by Excel — and I'd had enough. So I wrote Salon OS. Now opening it to fellow SG owners.",
    cta: 'WhatsApp me',
    secondary: 'See pricing',
    proof: '17 shops live every day · Customer 0 = Joe himself',
    bullets: [
      'GST F5 .xml one-click to IRAS',
      'CPF / SDL / FWL 2026 rates auto-applied',
      'iPhone SE PWA · 30-second checkout',
      'Cloudflare SG edge · data stays in SG'
    ]
  },
  pain: {
    title: 'Sound familiar?',
    sub: 'CN-built salon SaaS vs SG-native',
    oldCol: {
      title: 'Old mrrj / Meike / Boka',
      bullets: [
        'POS goes white at 2am · staff calls you',
        '2015 WeChat-applet UI',
        'Mixed traditional/simplified · machine-translated EN',
        'Support in Shenzhen · silent after 6pm SGT',
        'Quarterly GST F5 split by hand in Excel',
        'IR8A year-end: 2 weeks of typing',
        'Data export gated by support · priced in RMB',
        'Servers in Aliyun · PDPA grey area',
        'Mobile unusable · staff stuck at the desk PC'
      ]
    },
    newCol: {
      title: 'Salon OS · SG-native',
      bullets: [
        'Tailwind 4 · iOS PWA · 200ms response',
        'Simplified / English one-tap (ms / ta on roadmap)',
        'Joe + SG team · WhatsApp 4-12h SLA',
        'GST F5 .xml one-click · IR8A AIS direct upload',
        'CSV / SQL dump self-serve, free, anytime',
        'Cloudflare SG edge · backups in R2 SG region',
        'iPhone SE works fine · checkout from anywhere'
      ]
    }
  },
  features: {
    title: '6 core modules',
    sub: 'Not built for Americans. Built for SG salon owners.',
    items: [
      {
        title: 'POS checkout',
        body: '30-second tickets · package / value-card / pre-paid redemption in 1 tap · PayNow / card / NETS / cash · ≥ S$1000 dual-sign + bank-slip upload.'
      },
      {
        title: 'Members & cards',
        body: 'Contract liability reconciled monthly to zero variance · 35,000-card legacy import handled · customer self-checks balance via QR — no login needed.'
      },
      {
        title: 'Staff & attendance',
        body: 'QR + GPS dual-factor clock-in · staff PWA self-views commission / payslip / roster · 18-field payslip per SG Employment Act · saves managers 30 WhatsApp pings a month.'
      },
      {
        title: 'Reports',
        body: 'Daily/monthly close · cashflow · card-liability · commission recon — all derived from journal_postings, not hand-typed. Boss views from phone, not waiting on accountant.'
      },
      {
        title: 'SG compliance, native',
        body: 'GST F5 .xml one-click to IRAS · CPF 2026 rates · SDL 0.25% · FWL auto-tiered · IR8A AIS direct upload (full automation in Q3 roadmap).'
      },
      {
        title: 'WhatsApp integration',
        body: 'Meta Cloud API · auto receipts / reminders / public complaint form · staff message clients through the system — phone numbers stay hidden · 24h complaint SLA.'
      }
    ]
  },
  pricing: {
    title: 'Pricing · SGD · GST excluded',
    sub: 'First 50 customers: 3 months 50% off · free data migration · 30-day money back',
    annualNote: 'Annual billing shown · monthly billing ~25% more',
    promo: 'Launch promo: first 50 customers · 3 months 50% off + free data migration',
    tiers: [
      {
        id: 'lite',
        name: 'Lite',
        priceMonthly: 'S$ 88',
        priceMonthlyAnnualPaid: 'S$ 88/mo (annual)',
        unit: '/mo',
        blurb: 'New 1-2 shops · ≤ 8 staff',
        features: [
          'POS + card redemption',
          'Members / packages / pre-paid',
          'QR + GPS clock-in + roster',
          'Basic commission engine',
          '5 core reports',
          'GST F5 .xml one-click',
          'WhatsApp 100 msg/mo',
          'Email support · 48h SLA'
        ],
        cta: 'WhatsApp to try Lite',
        highlight: false
      },
      {
        id: 'pro',
        name: 'Pro',
        badge: 'Most popular',
        priceMonthly: 'S$ 248',
        priceMonthlyAnnualPaid: 'S$ 248/mo (annual)',
        unit: '/mo',
        blurb: 'Up to 3 shops · ≤ 25 staff',
        features: [
          'Everything in Lite',
          'Custom commission rules (service / card / product)',
          'Full 25-report suite',
          'IR8A / CPF / SDL monthly',
          'Public complaint form + auto-routing',
          'Multi-shop switch + transfer',
          'Dual-sign + bank slip on tickets ≥ S$1000',
          'WhatsApp 1000 msg/mo',
          'WhatsApp support · 12h SLA',
          '2-hour remote onboarding (staff trained in 3h)'
        ],
        cta: 'WhatsApp to try Pro',
        highlight: true
      },
      {
        id: 'chain',
        name: 'Chain',
        priceMonthly: 'From S$ 588',
        priceMonthlyAnnualPaid: 'From S$ 588 · quote',
        unit: '/mo',
        blurb: '4+ shops · unlimited staff / locations',
        features: [
          'Everything in Pro',
          'Unlimited shops / staff',
          'Cross-shop split + central inventory',
          'Custom dashboards',
          'Unlimited WhatsApp',
          'WhatsApp support · 4h SLA · dedicated channel',
          'Half-day on-site onboarding',
          'Priority custom report dev',
          'API access (Q3 roadmap)'
        ],
        cta: 'WhatsApp Joe for a quote',
        highlight: false
      }
    ],
    addonNote:
      'Add-ons (billed separately): on-site training, custom reports, WhatsApp Cloud API onboarding, legacy mrrj data archive on R2.'
  },
  compare: {
    title: 'Competitor pricing vs Salon OS',
    sub: '2026 public pricing · USD 1 = SGD 1.35',
    note: '* Competitor figures show entry pricing only. Vagaro / Booksy total cost typically runs 1.5-2× after SMS / Forms / Marketing add-ons. Salon OS bundles everything (except onboarding) into the listed tier.',
    columns: {
      brand: 'Vendor',
      starter: 'Entry',
      mid: 'Mid',
      high: 'High',
      sgCompliance: 'SG compliance',
      cn: 'Chinese UI',
      sgSupport: 'SG support',
      multistore: 'Multi-shop'
    },
    rows: [
      {
        name: 'Salon OS',
        starter: 'S$ 88',
        mid: 'S$ 248',
        high: 'S$ 588+',
        sgCompliance: 'yes',
        cn: 'yes',
        sgSupport: 'yes',
        multistore: 'yes'
      },
      {
        name: 'Vagaro',
        starter: '~S$ 40 (1 staff)',
        mid: '~S$ 95 + add-ons',
        high: '~S$ 200+',
        sgCompliance: 'no',
        cn: 'no',
        sgSupport: 'no',
        multistore: 'partial'
      },
      {
        name: 'Boulevard',
        starter: 'S$ 213+',
        mid: '—',
        high: 'quote',
        sgCompliance: 'no',
        cn: 'no',
        sgSupport: 'no',
        multistore: 'yes'
      },
      {
        name: 'Booksy',
        starter: '~S$ 40',
        mid: '~S$ 105',
        high: 'quote',
        sgCompliance: 'no',
        cn: 'no',
        sgSupport: 'no',
        multistore: 'partial'
      },
      {
        name: 'Phorest',
        starter: 'S$ 130+ quote',
        mid: 'quote',
        high: 'quote',
        sgCompliance: 'no',
        cn: 'no',
        sgSupport: 'no',
        multistore: 'yes'
      },
      {
        name: 'Mindbody',
        starter: '~S$ 175+',
        mid: 'quote',
        high: 'quote',
        sgCompliance: 'no',
        cn: 'no',
        sgSupport: 'no',
        multistore: 'yes'
      },
      {
        name: 'mrrj (CN)',
        starter: '~S$ 60',
        mid: '~S$ 150',
        high: '~S$ 400',
        sgCompliance: 'no',
        cn: 'yes',
        sgSupport: 'no',
        multistore: 'yes'
      }
    ],
    yes: '✓',
    no: '—'
  },
  caseStudy: {
    eyebrow: 'Case study',
    title: 'An SG salon group · 17 shops · live cutover',
    body: 'SG 5 brands · 17 shops · 38+ staff · 35,000+ members · S$ 2.5M card-liability book. Migrated off mrrjvip in a 2-week dual-run with zero data loss. Monthly close went from 3 days to 30 minutes.',
    metrics: [
      { label: 'Monthly close', before: '3 days', after: '30 min' },
      { label: 'IR8A year-end', before: '2 weeks manual', after: '1-click AIS' },
      { label: 'Card-liability variance', before: 'S$ 8000+/mo', after: 'S$ 0' },
      { label: 'Avg support response', before: '12h cross-tz', after: '4h SGT' }
    ],
    disclaimer: '* Customer name anonymised; reference call available under NDA.'
  },
  faq: {
    title: 'FAQ',
    sub: 'Top 10 questions SG owners ask in demos',
    items: [
      {
        q: 'Why switch if mrrj works for me?',
        a: 'Real question: does your bookkeeper still split GST F5 by hand? Type IR8A line by line? 3 shops × 8h/month × 12 months × hourly ≈ 3× a year of our subscription. The hours saved fund your 4th shop.'
      },
      {
        q: 'Is S$ 248/mo expensive?',
        a: "Pro tier ≈ one stylist's daily commission. Card-balance variance recovered in a year (~S$ 8k × 12 = S$ 96k) plus one avoided GST mis-filing fine far exceeds S$ 3000. Vagaro / Boulevard with add-ons usually run higher."
      },
      {
        q: 'Will I lose data on migration?',
        a: 'Dual-run (old + new in parallel for 2-4 weeks) · daily diff scripts · cut over only after you sign off. Joe cut over his own 17 shops with zero data loss — 35,000 cards + S$ 2.5M card liability migrated cleanly.'
      },
      {
        q: "What if my staff can't use it?",
        a: 'UI mirrors mrrj key flows (checkout, card redemption) — buttons in the same place. Pro includes 2h remote training + 3 staff how-to videos. Average staff trained in 3 hours.'
      },
      {
        q: 'What if Cloudflare goes down?',
        a: 'CF SLA is 99.99% — an order of magnitude above CN cloud uptime. Daily SQL dump auto-archived to R2 SG region. You can pull your full data any time. We never lock fields.'
      },
      {
        q: 'How long does the contract lock me?',
        a: "It doesn't. Monthly cancel any time (30-day written notice) · annual gives 9% off in exchange for commitment · 30-day money back, no questions (annual prorated by month)."
      },
      {
        q: 'I have 8 shops — can you handle that?',
        a: 'Joe cut over 17 shops himself — Customer 0 is me. Chain tier is built for multi-shop: cross-shop transfers, central inventory, profit splits, 4h WhatsApp SLA + dedicated channel.'
      },
      {
        q: 'Is WhatsApp Cloud API setup hard?',
        a: 'We register your Meta Business Suite, file the templates, walk approval end-to-end. You just sign authorisation. One-time S$ 480 add-on, done.'
      },
      {
        q: 'Where is data stored? PDPA?',
        a: 'All data on Cloudflare SG edge · backups in R2 SG region · never leaves SG. Full SQL dump + CSV returned within 30 days of termination, no field encryption lock.'
      },
      {
        q: 'Can I try before I buy?',
        a: 'Yes. After a 30-min demo we open a 7-day sandbox with a slice of your real data, so 1-2 store managers can poke around. Sign only if you like it.'
      }
    ]
  },
  cta: {
    title: 'WhatsApp me directly',
    body: "I'm Joe — SG salon owner, 17 shops. Not selling, just connecting. Usually reply within 30 seconds. No support queue.",
    primary: 'WhatsApp +65 9296 2667',
    secondary: 'See pricing',
    waLabel: "Hi Joe, I'd like to know more about Salon OS"
  },
  footer: {
    tagline: 'Salon OS · SG salon SaaS · Built by Joe',
    contact: 'WhatsApp +65 9296 2667 · Singapore',
    rights: '© 2026 Salon OS · All rights reserved',
    progressNote:
      '* Some modules (WebAuthn biometric login, fully-automated IR8A AIS upload, public API) ship per roadmap; the contract appendix at signing is authoritative. See docs/PROGRESS.md.'
  }
};

const map: Record<SalesLocale, Messages> = { 'zh-CN': zhCN, en };

export function pickMessages(locale: string): Messages {
  return locale === 'en' ? map.en : map['zh-CN'];
}
