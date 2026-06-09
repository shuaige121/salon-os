/**
 * Member fixtures — A3 · pre-backend mock.
 *
 * Field dictionary: docs/MRRJ-REFERENCE.md §2.1.
 * Money is BIGINT cents per MASTER-PLAN §10. Display → divide by 100.
 *
 * Dashboard script id=D (`topVIP` 50 + `atRisk` 85 + `bdVIP` 200 ~ 300) was
 * not in the repo when A3 ran, so we seed ~45 records that cover every RFM
 * bucket, balance band, and store we expose in /members. Replace wholesale
 * with the bootstrap `memberExport` data once A5 lands the CSV importer.
 */

export type RfmBucket =
  | 'Champion'
  | 'Loyal'
  | 'Regular'
  | 'AtRisk'
  | 'Dead'
  | 'Lost'
  | 'New'
  | 'Others';

export type Gender = 'F' | 'M' | 'other';

export interface Member {
  id: string;
  name: string;
  /** full mobile — UI applies RBAC mask at render time */
  mobile: string;
  gender: Gender;
  birthday: string | null; // ISO date
  storeId: string;
  /** primary stylist id (A4 owns /staff) */
  staffName: string;
  balanceCents: number; // BIGINT cents
  consumeCount: number;
  lastVisit: string | null;
  daysAway: number;
  daysTo: number; // days-to-birthday
  rfmBucket: RfmBucket;
  joinedAt: string;
  tags: string[];
  points: number;
  note?: string;
}

export type TopupKind = 'topup' | 'consume' | 'refund' | 'adjust';

export interface CardTxn {
  id: string;
  kind: TopupKind;
  amountCents: number; // + for topup, - for consume
  giftCents?: number;
  paymentMethod?: string;
  store: string;
  operator: string;
  note?: string;
  at: string;
}

export interface CountCard {
  id: string;
  type: string;
  remaining: number;
  totalSessions: number;
  expiresAt: string;
  boughtAt: string;
  priceCents: number;
}

export interface ConsumeOrder {
  id: string;
  orderSn: string;
  at: string;
  store: string;
  items: string[];
  staffName: string;
  amountCents: number;
  paymentMethod: string;
}

export interface PointsLedgerRow {
  id: string;
  kind: 'earn' | 'redeem' | 'adjust';
  delta: number;
  balanceAfter: number;
  note: string;
  at: string;
}

// ─── Fixtures ───────────────────────────────────────────────────────────────

/**
 * 45 members — ~10 per bucket mix. Birthday-proximity (`daysTo`) drives the
 * "生日 VIP" surfacing; `daysAway` drives dormant / at-risk filtering.
 */
export const MOCK_MEMBERS: Member[] = [
  // ── Champions ────────────────────────────────────────────────────────────
  {
    id: 'M001',
    name: '林美玲',
    mobile: '+65 9123 4571',
    gender: 'F',
    birthday: '1982-05-02',
    storeId: 'store_dan_hana_ion',
    staffName: 'Amy Tan',
    balanceCents: 482_30_00,
    consumeCount: 128,
    lastVisit: '2026-04-19',
    daysAway: 3,
    daysTo: 10,
    rfmBucket: 'Champion',
    joinedAt: '2018-03-11',
    tags: ['VIP', '长期客户', '剪+染组合'],
    points: 12_480,
    note: '客户偏好 bob 短发，对苯二胺过敏'
  },
  {
    id: 'M002',
    name: 'Catherine Wee',
    mobile: '+65 9845 2210',
    gender: 'F',
    birthday: '1975-11-18',
    storeId: 'store_dan_hana_suntec',
    staffName: 'Rachel Lim',
    balanceCents: 612_80_00,
    consumeCount: 94,
    lastVisit: '2026-04-20',
    daysAway: 2,
    daysTo: 210,
    rfmBucket: 'Champion',
    joinedAt: '2017-09-02',
    tags: ['VIP', '染发', '高频'],
    points: 18_220
  },
  {
    id: 'M003',
    name: '周晓雯',
    mobile: '+65 9032 1145',
    gender: 'F',
    birthday: '1990-07-24',
    storeId: 'store_dan_hana_jurong',
    staffName: 'Serena Goh',
    balanceCents: 338_00_00,
    consumeCount: 76,
    lastVisit: '2026-04-18',
    daysAway: 4,
    daysTo: 93,
    rfmBucket: 'Champion',
    joinedAt: '2019-01-14',
    tags: ['VIP', '烫发'],
    points: 9_850
  },
  {
    id: 'M004',
    name: 'Siti Aminah',
    mobile: '+65 8212 9930',
    gender: 'F',
    birthday: '1988-02-11',
    storeId: 'store_dan_hana_tampines',
    staffName: 'Priya Raj',
    balanceCents: 205_70_00,
    consumeCount: 62,
    lastVisit: '2026-04-15',
    daysAway: 7,
    daysTo: 295,
    rfmBucket: 'Champion',
    joinedAt: '2020-08-22',
    tags: ['高频', '剪发'],
    points: 6_420
  },
  {
    id: 'M005',
    name: '李雯雯',
    mobile: '+65 9112 4432',
    gender: 'F',
    birthday: '1986-04-30',
    storeId: 'store_dan_hana_ion',
    staffName: 'Amy Tan',
    balanceCents: 428_00_00,
    consumeCount: 108,
    lastVisit: '2026-04-17',
    daysAway: 5,
    daysTo: 8,
    rfmBucket: 'Champion',
    joinedAt: '2018-11-05',
    tags: ['VIP', '生日 VIP', '染发'],
    points: 14_050
  },
  // ── Loyal ─────────────────────────────────────────────────────────────────
  {
    id: 'M006',
    name: 'Karen Lim',
    mobile: '+65 9567 0012',
    gender: 'F',
    birthday: '1980-08-14',
    storeId: 'store_dan_hana_ion',
    staffName: 'Amy Tan',
    balanceCents: 178_40_00,
    consumeCount: 48,
    lastVisit: '2026-04-10',
    daysAway: 12,
    daysTo: 114,
    rfmBucket: 'Loyal',
    joinedAt: '2019-06-19',
    tags: ['剪发'],
    points: 4_120
  },
  {
    id: 'M007',
    name: '王雪芳',
    mobile: '+65 8845 3320',
    gender: 'F',
    birthday: '1984-03-07',
    storeId: 'store_dan_hana_ncity',
    staffName: 'Jenny Wu',
    balanceCents: 120_00_00,
    consumeCount: 42,
    lastVisit: '2026-04-08',
    daysAway: 14,
    daysTo: 319,
    rfmBucket: 'Loyal',
    joinedAt: '2020-02-10',
    tags: ['染烫'],
    points: 3_760
  },
  {
    id: 'M008',
    name: 'Mohd Hafiz',
    mobile: '+65 9001 8823',
    gender: 'M',
    birthday: '1992-12-01',
    storeId: 'store_dan_hana_vivo',
    staffName: 'Leon Ho',
    balanceCents: 96_50_00,
    consumeCount: 36,
    lastVisit: '2026-04-05',
    daysAway: 17,
    daysTo: 223,
    rfmBucket: 'Loyal',
    joinedAt: '2021-03-17',
    tags: ['剪发', '男士'],
    points: 2_980
  },
  {
    id: 'M009',
    name: '张丽华',
    mobile: '+65 8223 7761',
    gender: 'F',
    birthday: '1979-06-20',
    storeId: 'store_dan_hana_cwp',
    staffName: 'Angela Chan',
    balanceCents: 284_60_00,
    consumeCount: 55,
    lastVisit: '2026-04-12',
    daysAway: 10,
    daysTo: 59,
    rfmBucket: 'Loyal',
    joinedAt: '2018-12-02',
    tags: ['染发', 'VIP'],
    points: 5_600
  },
  {
    id: 'M010',
    name: 'Jessica Koh',
    mobile: '+65 9112 0088',
    gender: 'F',
    birthday: '1995-10-10',
    storeId: 'store_dan_hana_ion',
    staffName: 'Amy Tan',
    balanceCents: 155_00_00,
    consumeCount: 38,
    lastVisit: '2026-04-11',
    daysAway: 11,
    daysTo: 171,
    rfmBucket: 'Loyal',
    joinedAt: '2020-07-09',
    tags: ['烫发'],
    points: 3_400
  },
  // ── Regular ──────────────────────────────────────────────────────────────
  {
    id: 'M011',
    name: '陈珮玲',
    mobile: '+65 8912 5533',
    gender: 'F',
    birthday: '1989-09-21',
    storeId: 'store_dan_hana_suntec',
    staffName: 'Rachel Lim',
    balanceCents: 64_20_00,
    consumeCount: 20,
    lastVisit: '2026-04-01',
    daysAway: 21,
    daysTo: 152,
    rfmBucket: 'Regular',
    joinedAt: '2021-11-22',
    tags: ['剪发'],
    points: 1_840
  },
  {
    id: 'M012',
    name: 'Aisha Kumar',
    mobile: '+65 8334 2201',
    gender: 'F',
    birthday: '1983-01-05',
    storeId: 'store_dan_hana_tampines',
    staffName: 'Priya Raj',
    balanceCents: 42_80_00,
    consumeCount: 15,
    lastVisit: '2026-03-28',
    daysAway: 25,
    daysTo: 258,
    rfmBucket: 'Regular',
    joinedAt: '2022-03-14',
    tags: ['染发'],
    points: 1_220
  },
  {
    id: 'M013',
    name: '黄一诺',
    mobile: '+65 9078 6620',
    gender: 'F',
    birthday: '1996-04-28',
    storeId: 'store_dan_hana_vivo',
    staffName: 'Leon Ho',
    balanceCents: 38_00_00,
    consumeCount: 14,
    lastVisit: '2026-03-26',
    daysAway: 27,
    daysTo: 6,
    rfmBucket: 'Regular',
    joinedAt: '2022-09-12',
    tags: ['生日 VIP'],
    points: 980
  },
  {
    id: 'M014',
    name: 'Priscilla Ng',
    mobile: '+65 8812 4411',
    gender: 'F',
    birthday: '1991-12-15',
    storeId: 'store_dan_hana_ncity',
    staffName: 'Jenny Wu',
    balanceCents: 88_00_00,
    consumeCount: 22,
    lastVisit: '2026-04-02',
    daysAway: 20,
    daysTo: 237,
    rfmBucket: 'Regular',
    joinedAt: '2021-05-07',
    tags: ['剪染组合'],
    points: 2_120
  },
  {
    id: 'M015',
    name: '吴嘉欣',
    mobile: '+65 9334 0022',
    gender: 'F',
    birthday: '1987-07-11',
    storeId: 'store_dan_hana_jurong',
    staffName: 'Serena Goh',
    balanceCents: 59_40_00,
    consumeCount: 18,
    lastVisit: '2026-03-30',
    daysAway: 23,
    daysTo: 80,
    rfmBucket: 'Regular',
    joinedAt: '2022-01-18',
    tags: ['剪发'],
    points: 1_540
  },
  // ── AtRisk ────────────────────────────────────────────────────────────────
  {
    id: 'M016',
    name: '郑婉君',
    mobile: '+65 8112 3390',
    gender: 'F',
    birthday: '1985-02-27',
    storeId: 'store_dan_hana_ion',
    staffName: 'Amy Tan',
    balanceCents: 212_80_00,
    consumeCount: 34,
    lastVisit: '2026-01-15',
    daysAway: 97,
    daysTo: 311,
    rfmBucket: 'AtRisk',
    joinedAt: '2019-10-30',
    tags: ['沉睡提醒', 'VIP'],
    points: 4_560
  },
  {
    id: 'M017',
    name: 'Gloria Chen',
    mobile: '+65 8667 3301',
    gender: 'F',
    birthday: '1978-06-03',
    storeId: 'store_dan_hana_suntec',
    staffName: 'Rachel Lim',
    balanceCents: 148_50_00,
    consumeCount: 28,
    lastVisit: '2026-01-08',
    daysAway: 104,
    daysTo: 42,
    rfmBucket: 'AtRisk',
    joinedAt: '2018-04-16',
    tags: ['沉睡提醒'],
    points: 2_800
  },
  {
    id: 'M018',
    name: '李佳慧',
    mobile: '+65 9223 4488',
    gender: 'F',
    birthday: '1993-03-18',
    storeId: 'store_dan_hana_ion',
    staffName: 'Amy Tan',
    balanceCents: 98_20_00,
    consumeCount: 19,
    lastVisit: '2025-12-20',
    daysAway: 123,
    daysTo: 331,
    rfmBucket: 'AtRisk',
    joinedAt: '2020-02-28',
    tags: ['沉睡提醒'],
    points: 1_980
  },
  {
    id: 'M019',
    name: '陈俊杰',
    mobile: '+65 8090 4455',
    gender: 'M',
    birthday: '1982-11-25',
    storeId: 'store_dan_hana_tampines',
    staffName: 'Priya Raj',
    balanceCents: 60_00_00,
    consumeCount: 15,
    lastVisit: '2025-11-30',
    daysAway: 143,
    daysTo: 216,
    rfmBucket: 'AtRisk',
    joinedAt: '2019-05-19',
    tags: ['男士', '沉睡提醒'],
    points: 1_120
  },
  {
    id: 'M020',
    name: 'Nurul Izzati',
    mobile: '+65 8331 2299',
    gender: 'F',
    birthday: '1990-09-06',
    storeId: 'store_dan_hana_vivo',
    staffName: 'Leon Ho',
    balanceCents: 84_30_00,
    consumeCount: 17,
    lastVisit: '2025-12-02',
    daysAway: 141,
    daysTo: 136,
    rfmBucket: 'AtRisk',
    joinedAt: '2021-07-04',
    tags: ['沉睡提醒'],
    points: 1_440
  },
  // ── Dead ──────────────────────────────────────────────────────────────────
  {
    id: 'M021',
    name: '陆安琪',
    mobile: '+65 8990 3311',
    gender: 'F',
    birthday: '1984-07-19',
    storeId: 'store_dan_hana_cwp',
    staffName: 'Angela Chan',
    balanceCents: 142_00_00,
    consumeCount: 24,
    lastVisit: '2025-06-12',
    daysAway: 313,
    daysTo: 88,
    rfmBucket: 'Dead',
    joinedAt: '2018-08-11',
    tags: ['超沉睡', '召回'],
    points: 2_200
  },
  {
    id: 'M022',
    name: 'Rebecca Teo',
    mobile: '+65 9667 1122',
    gender: 'F',
    birthday: '1973-04-02',
    storeId: 'store_dan_hana_ncity',
    staffName: 'Jenny Wu',
    balanceCents: 78_00_00,
    consumeCount: 22,
    lastVisit: '2025-05-20',
    daysAway: 336,
    daysTo: 345,
    rfmBucket: 'Dead',
    joinedAt: '2017-11-23',
    tags: ['召回'],
    points: 1_560
  },
  {
    id: 'M023',
    name: '邓慧敏',
    mobile: '+65 8223 9988',
    gender: 'F',
    birthday: '1988-10-08',
    storeId: 'store_dan_hana_jurong',
    staffName: 'Serena Goh',
    balanceCents: 38_40_00,
    consumeCount: 12,
    lastVisit: '2025-07-01',
    daysAway: 294,
    daysTo: 169,
    rfmBucket: 'Dead',
    joinedAt: '2020-04-22',
    tags: ['召回'],
    points: 820
  },
  // ── Lost ──────────────────────────────────────────────────────────────────
  {
    id: 'M024',
    name: 'Melvin Tan',
    mobile: '+65 9223 1189',
    gender: 'M',
    birthday: '1982-05-14',
    storeId: 'store_dan_hana_ion',
    staffName: 'Amy Tan',
    balanceCents: 0,
    consumeCount: 8,
    lastVisit: '2024-09-08',
    daysAway: 591,
    daysTo: 22,
    rfmBucket: 'Lost',
    joinedAt: '2022-04-19',
    tags: ['流失'],
    points: 0
  },
  {
    id: 'M025',
    name: '冯子涵',
    mobile: '+65 8443 2290',
    gender: 'F',
    birthday: '1996-12-20',
    storeId: 'store_dan_hana_suntec',
    staffName: 'Rachel Lim',
    balanceCents: 0,
    consumeCount: 5,
    lastVisit: '2024-07-22',
    daysAway: 639,
    daysTo: 242,
    rfmBucket: 'Lost',
    joinedAt: '2023-01-08',
    tags: ['流失'],
    points: 0
  },
  {
    id: 'M026',
    name: 'Prakash Iyer',
    mobile: '+65 8002 3344',
    gender: 'M',
    birthday: '1979-08-01',
    storeId: 'store_dan_hana_tampines',
    staffName: 'Priya Raj',
    balanceCents: 0,
    consumeCount: 6,
    lastVisit: '2024-08-14',
    daysAway: 616,
    daysTo: 101,
    rfmBucket: 'Lost',
    joinedAt: '2022-10-02',
    tags: ['流失'],
    points: 0
  },
  // ── New ──────────────────────────────────────────────────────────────────
  {
    id: 'M027',
    name: '邱妍君',
    mobile: '+65 8990 5544',
    gender: 'F',
    birthday: '1998-11-12',
    storeId: 'store_dan_hana_ion',
    staffName: 'Amy Tan',
    balanceCents: 30_00_00,
    consumeCount: 2,
    lastVisit: '2026-04-20',
    daysAway: 2,
    daysTo: 204,
    rfmBucket: 'New',
    joinedAt: '2026-04-01',
    tags: ['新会员'],
    points: 120
  },
  {
    id: 'M028',
    name: 'Amanda Ong',
    mobile: '+65 8112 8800',
    gender: 'F',
    birthday: '2000-03-01',
    storeId: 'store_dan_hana_jurong',
    staffName: 'Serena Goh',
    balanceCents: 50_00_00,
    consumeCount: 3,
    lastVisit: '2026-04-18',
    daysAway: 4,
    daysTo: 313,
    rfmBucket: 'New',
    joinedAt: '2026-03-20',
    tags: ['新会员'],
    points: 260
  },
  {
    id: 'M029',
    name: '何雅婷',
    mobile: '+65 9880 1122',
    gender: 'F',
    birthday: '1999-04-30',
    storeId: 'store_dan_hana_suntec',
    staffName: 'Rachel Lim',
    balanceCents: 20_00_00,
    consumeCount: 1,
    lastVisit: '2026-04-14',
    daysAway: 8,
    daysTo: 8,
    rfmBucket: 'New',
    joinedAt: '2026-04-14',
    tags: ['新会员', '生日 VIP'],
    points: 60
  },
  {
    id: 'M030',
    name: 'Jonathan Lee',
    mobile: '+65 9443 2211',
    gender: 'M',
    birthday: '1995-06-17',
    storeId: 'store_dan_hana_vivo',
    staffName: 'Leon Ho',
    balanceCents: 40_00_00,
    consumeCount: 2,
    lastVisit: '2026-04-16',
    daysAway: 6,
    daysTo: 56,
    rfmBucket: 'New',
    joinedAt: '2026-03-29',
    tags: ['新会员', '男士'],
    points: 160
  },
  // ── More mixed to pad 45 ──────────────────────────────────────────────────
  {
    id: 'M031',
    name: '苏雅文',
    mobile: '+65 9118 7733',
    gender: 'F',
    birthday: '1981-02-04',
    storeId: 'store_dan_hana_ion',
    staffName: 'Amy Tan',
    balanceCents: 356_20_00,
    consumeCount: 88,
    lastVisit: '2026-04-16',
    daysAway: 6,
    daysTo: 288,
    rfmBucket: 'Loyal',
    joinedAt: '2019-03-05',
    tags: ['染发', 'VIP'],
    points: 7_320
  },
  {
    id: 'M032',
    name: 'Vivienne Goh',
    mobile: '+65 8443 7788',
    gender: 'F',
    birthday: '1994-08-23',
    storeId: 'store_dan_hana_cwp',
    staffName: 'Angela Chan',
    balanceCents: 188_00_00,
    consumeCount: 46,
    lastVisit: '2026-04-13',
    daysAway: 9,
    daysTo: 123,
    rfmBucket: 'Loyal',
    joinedAt: '2020-11-12',
    tags: ['剪染'],
    points: 3_980
  },
  {
    id: 'M033',
    name: '章文静',
    mobile: '+65 9667 2299',
    gender: 'F',
    birthday: '1977-05-29',
    storeId: 'store_dan_hana_tampines',
    staffName: 'Priya Raj',
    balanceCents: 468_50_00,
    consumeCount: 112,
    lastVisit: '2026-04-21',
    daysAway: 1,
    daysTo: 37,
    rfmBucket: 'Champion',
    joinedAt: '2016-07-08',
    tags: ['VIP', '高频', '染烫'],
    points: 15_600
  },
  {
    id: 'M034',
    name: 'Khairul Anwar',
    mobile: '+65 8112 1199',
    gender: 'M',
    birthday: '1985-09-15',
    storeId: 'store_dan_hana_jurong',
    staffName: 'Serena Goh',
    balanceCents: 72_00_00,
    consumeCount: 21,
    lastVisit: '2026-03-25',
    daysAway: 28,
    daysTo: 146,
    rfmBucket: 'Regular',
    joinedAt: '2021-08-18',
    tags: ['剪发', '男士'],
    points: 1_620
  },
  {
    id: 'M035',
    name: '谢心仪',
    mobile: '+65 9990 2020',
    gender: 'F',
    birthday: '1990-01-30',
    storeId: 'store_dan_hana_ncity',
    staffName: 'Jenny Wu',
    balanceCents: 125_00_00,
    consumeCount: 32,
    lastVisit: '2026-04-07',
    daysAway: 15,
    daysTo: 283,
    rfmBucket: 'Regular',
    joinedAt: '2021-02-11',
    tags: ['染发'],
    points: 2_780
  },
  {
    id: 'M036',
    name: 'Emily Tan',
    mobile: '+65 8312 0099',
    gender: 'F',
    birthday: '1993-07-06',
    storeId: 'store_dan_hana_suntec',
    staffName: 'Rachel Lim',
    balanceCents: 98_00_00,
    consumeCount: 25,
    lastVisit: '2026-04-09',
    daysAway: 13,
    daysTo: 75,
    rfmBucket: 'Regular',
    joinedAt: '2021-06-30',
    tags: ['剪染组合'],
    points: 2_140
  },
  {
    id: 'M037',
    name: '莫雨欣',
    mobile: '+65 9002 4477',
    gender: 'F',
    birthday: '1998-04-25',
    storeId: 'store_dan_hana_vivo',
    staffName: 'Leon Ho',
    balanceCents: 68_80_00,
    consumeCount: 18,
    lastVisit: '2026-04-04',
    daysAway: 18,
    daysTo: 3,
    rfmBucket: 'Regular',
    joinedAt: '2022-05-14',
    tags: ['生日 VIP', '烫发'],
    points: 1_480
  },
  {
    id: 'M038',
    name: '罗心怡',
    mobile: '+65 8778 3300',
    gender: 'F',
    birthday: '1983-09-09',
    storeId: 'store_dan_hana_ion',
    staffName: 'Amy Tan',
    balanceCents: 256_00_00,
    consumeCount: 58,
    lastVisit: '2026-01-03',
    daysAway: 109,
    daysTo: 140,
    rfmBucket: 'AtRisk',
    joinedAt: '2019-08-27',
    tags: ['沉睡提醒', 'VIP'],
    points: 4_820
  },
  {
    id: 'M039',
    name: 'Priya Krishnan',
    mobile: '+65 9009 5599',
    gender: 'F',
    birthday: '1987-11-23',
    storeId: 'store_dan_hana_tampines',
    staffName: 'Priya Raj',
    balanceCents: 32_00_00,
    consumeCount: 9,
    lastVisit: '2025-09-04',
    daysAway: 230,
    daysTo: 215,
    rfmBucket: 'Dead',
    joinedAt: '2021-12-15',
    tags: ['召回'],
    points: 620
  },
  {
    id: 'M040',
    name: '曾美惠',
    mobile: '+65 8445 6611',
    gender: 'F',
    birthday: '1992-06-18',
    storeId: 'store_dan_hana_cwp',
    staffName: 'Angela Chan',
    balanceCents: 0,
    consumeCount: 4,
    lastVisit: '2024-06-11',
    daysAway: 680,
    daysTo: 57,
    rfmBucket: 'Lost',
    joinedAt: '2023-01-25',
    tags: ['流失'],
    points: 0
  },
  {
    id: 'M041',
    name: 'Rohini Das',
    mobile: '+65 9884 2200',
    gender: 'F',
    birthday: '1997-10-05',
    storeId: 'store_dan_hana_jurong',
    staffName: 'Serena Goh',
    balanceCents: 20_00_00,
    consumeCount: 1,
    lastVisit: '2026-04-11',
    daysAway: 11,
    daysTo: 166,
    rfmBucket: 'New',
    joinedAt: '2026-04-11',
    tags: ['新会员'],
    points: 40
  },
  {
    id: 'M042',
    name: '范小怡',
    mobile: '+65 9776 3311',
    gender: 'F',
    birthday: '1989-12-27',
    storeId: 'store_dan_hana_suntec',
    staffName: 'Rachel Lim',
    balanceCents: 208_60_00,
    consumeCount: 72,
    lastVisit: '2026-04-14',
    daysAway: 8,
    daysTo: 249,
    rfmBucket: 'Loyal',
    joinedAt: '2019-11-30',
    tags: ['染发', 'VIP'],
    points: 5_120
  },
  {
    id: 'M043',
    name: 'Tiffany Lau',
    mobile: '+65 8990 0088',
    gender: 'F',
    birthday: '1985-03-22',
    storeId: 'store_dan_hana_ncity',
    staffName: 'Jenny Wu',
    balanceCents: 312_00_00,
    consumeCount: 102,
    lastVisit: '2026-04-20',
    daysAway: 2,
    daysTo: 334,
    rfmBucket: 'Champion',
    joinedAt: '2017-05-06',
    tags: ['VIP', '长期客户'],
    points: 11_440
  },
  {
    id: 'M044',
    name: '谭语桐',
    mobile: '+65 8223 6611',
    gender: 'F',
    birthday: '2001-08-08',
    storeId: 'store_dan_hana_vivo',
    staffName: 'Leon Ho',
    balanceCents: 25_00_00,
    consumeCount: 2,
    lastVisit: '2026-04-12',
    daysAway: 10,
    daysTo: 108,
    rfmBucket: 'New',
    joinedAt: '2026-03-17',
    tags: ['新会员'],
    points: 90
  },
  {
    id: 'M045',
    name: 'Olivia Wong',
    mobile: '+65 9667 3322',
    gender: 'F',
    birthday: '1976-10-14',
    storeId: 'store_dan_hana_ion',
    staffName: 'Amy Tan',
    balanceCents: 552_00_00,
    consumeCount: 134,
    lastVisit: '2026-04-21',
    daysAway: 1,
    daysTo: 175,
    rfmBucket: 'Champion',
    joinedAt: '2015-11-28',
    tags: ['VIP', '超长期', '染烫'],
    points: 19_800
  }
];

// ─── Per-member detail fixtures (id -> txns/cards/orders/points) ────────────

function seedInt(seed: string, mod: number): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return Math.abs(h) % mod;
}

/**
 * Deterministic card-money timeline per member. For UI this is enough — A5
 * replaces with real `transactions` join at Phase 3.
 */
export function getCardTxns(memberId: string): CardTxn[] {
  const m = MOCK_MEMBERS.find((x) => x.id === memberId);
  if (!m) return [];
  const store = storeNameLocal(m.storeId);
  const rows: CardTxn[] = [
    {
      id: `tx_${memberId}_1`,
      kind: 'topup',
      amountCents: 200_00_00,
      giftCents: 50_00_00,
      paymentMethod: 'PayNow',
      store,
      operator: m.staffName,
      note: '充 200 送 50',
      at: m.joinedAt + 'T10:14:00+08:00'
    },
    {
      id: `tx_${memberId}_2`,
      kind: 'consume',
      amountCents: -98_00_00,
      paymentMethod: '卡金',
      store,
      operator: m.staffName,
      note: '剪发 + 深层护理',
      at: shiftDate(m.joinedAt, 45) + 'T15:02:00+08:00'
    },
    {
      id: `tx_${memberId}_3`,
      kind: 'topup',
      amountCents: 300_00_00,
      giftCents: 90_00_00,
      paymentMethod: 'Visa',
      store,
      operator: m.staffName,
      note: '年度续卡',
      at: shiftDate(m.joinedAt, 180) + 'T11:30:00+08:00'
    },
    {
      id: `tx_${memberId}_4`,
      kind: 'consume',
      amountCents: -156_00_00,
      paymentMethod: '卡金',
      store,
      operator: m.staffName,
      note: '染发 (棕色)',
      at: shiftDate(m.lastVisit ?? m.joinedAt, -60) + 'T14:11:00+08:00'
    },
    {
      id: `tx_${memberId}_5`,
      kind: 'consume',
      amountCents: -88_00_00,
      paymentMethod: '卡金',
      store,
      operator: m.staffName,
      note: '剪发',
      at: (m.lastVisit ?? m.joinedAt) + 'T16:22:00+08:00'
    }
  ];
  // adjust / refund spice for some members
  if (seedInt(memberId, 3) === 0) {
    rows.splice(2, 0, {
      id: `tx_${memberId}_adj`,
      kind: 'adjust',
      amountCents: 20_00_00,
      paymentMethod: '调账',
      store,
      operator: '财务·fin1',
      note: '系统补偿',
      at: shiftDate(m.joinedAt, 90) + 'T09:00:00+08:00'
    });
  }
  return rows.sort((a, b) => b.at.localeCompare(a.at));
}

/** Count-card packages the member currently holds. */
export function getCountCards(memberId: string): CountCard[] {
  const m = MOCK_MEMBERS.find((x) => x.id === memberId);
  if (!m) return [];
  const rand = seedInt(memberId, 4);
  if (rand === 0) return [];
  const base: CountCard[] = [
    {
      id: `cc_${memberId}_1`,
      type: '染发 10 次卡',
      remaining: 4,
      totalSessions: 10,
      priceCents: 880_00_00,
      boughtAt: shiftDate(m.joinedAt, 10),
      expiresAt: '2026-12-31'
    }
  ];
  if (rand > 1) {
    base.push({
      id: `cc_${memberId}_2`,
      type: '深层护理 6 次卡',
      remaining: 2,
      totalSessions: 6,
      priceCents: 360_00_00,
      boughtAt: shiftDate(m.joinedAt, 60),
      expiresAt: '2026-09-30'
    });
  }
  return base;
}

/** Consumption order history — newest first. */
export function getConsumeOrders(memberId: string): ConsumeOrder[] {
  const m = MOCK_MEMBERS.find((x) => x.id === memberId);
  if (!m) return [];
  const last = m.lastVisit ?? m.joinedAt;
  const store = storeNameLocal(m.storeId);
  const methods = ['卡金', '卡金', 'PayNow', 'Visa', '卡金'];
  const items = [
    ['剪发'],
    ['染发 (棕色)', '护理'],
    ['烫发'],
    ['剪发', '刘海修剪'],
    ['焗油', '头皮护理']
  ];
  return Array.from({ length: Math.min(5, Math.max(2, m.consumeCount % 6)) }).map(
    (_, i) => ({
      id: `ord_${memberId}_${i}`,
      orderSn: `Z${last.replace(/-/g, '').slice(0, 8)}${String(100 + i).padStart(4, '0')}`,
      at: shiftDate(last, -i * 30) + 'T14:32:00+08:00',
      store,
      items: items[i % items.length]!,
      staffName: m.staffName,
      amountCents: (60 + ((i * 37 + seedInt(memberId, 80)) % 200)) * 100,
      paymentMethod: methods[i % methods.length]!
    })
  );
}

/** Points ledger — oldest → newest. */
export function getPointsLedger(memberId: string): PointsLedgerRow[] {
  const m = MOCK_MEMBERS.find((x) => x.id === memberId);
  if (!m) return [];
  const total = m.points;
  // Deltas must sum exactly to `total` so the final running balance equals
  // member.points (the headline shown elsewhere). The last earn row closes the
  // gap instead of an independent Math.max() floor that broke the invariant.
  const d1 = Math.round(total * 0.4);
  const d2 = Math.round(total * 0.4);
  const d3 = -Math.round(total * 0.1);
  const d4 = total - (d1 + d2 + d3);
  let running = 0;
  const rows: PointsLedgerRow[] = [
    {
      id: `p_${memberId}_1`,
      kind: 'earn',
      delta: d1,
      balanceAfter: 0,
      note: '历史消费累计',
      at: shiftDate(m.joinedAt, 30)
    },
    {
      id: `p_${memberId}_2`,
      kind: 'earn',
      delta: d2,
      balanceAfter: 0,
      note: '充值赠送积分',
      at: shiftDate(m.joinedAt, 180)
    },
    {
      id: `p_${memberId}_3`,
      kind: 'redeem',
      delta: d3,
      balanceAfter: 0,
      note: '兑换护发精油',
      at: shiftDate(m.lastVisit ?? m.joinedAt, -60)
    },
    {
      id: `p_${memberId}_4`,
      kind: 'earn',
      delta: d4,
      balanceAfter: 0,
      note: '最近消费',
      at: m.lastVisit ?? m.joinedAt
    }
  ];
  return rows.map((r) => {
    running += r.delta;
    return { ...r, balanceAfter: running };
  });
}

// ─── Tag tree — all tags we expose in the sheet ─────────────────────────────

export interface TagGroup {
  label: string;
  labelEn: string;
  tags: string[];
}

export const TAG_TREE: TagGroup[] = [
  {
    label: '等级',
    labelEn: 'Tier',
    tags: ['VIP', '新会员', '长期客户', '超长期', '高频']
  },
  {
    label: '服务偏好',
    labelEn: 'Service',
    tags: ['剪发', '染发', '烫发', '染烫', '剪染组合', '焗油', '头皮护理']
  },
  {
    label: '群组',
    labelEn: 'Group',
    tags: ['男士', '生日 VIP', '孕妇', '敏感发质']
  },
  {
    label: '状态',
    labelEn: 'Status',
    tags: ['沉睡提醒', '超沉睡', '召回', '流失']
  }
];

// ─── Internals ─────────────────────────────────────────────────────────────

function storeNameLocal(id: string): string {
  // Duplicated to avoid circular import; real list is in fixtures/stores.ts
  const map: Record<string, string> = {
    store_dan_hana_ion: 'Dan Hana ION',
    store_dan_hana_suntec: 'Dan Hana Suntec',
    store_dan_hana_jurong: 'Dan Hana Jurong Point',
    store_dan_hana_tampines: 'Dan Hana Tampines Mall',
    store_dan_hana_ncity: 'Dan Hana Nex City',
    store_dan_hana_vivo: 'Dan Hana VivoCity',
    store_dan_hana_cwp: 'Dan Hana Causeway Point'
  };
  return map[id] ?? id;
}

function shiftDate(iso: string, days: number): string {
  const d = new Date(iso);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Lookup helper used by detail page. */
export function getMember(id: string): Member | undefined {
  return MOCK_MEMBERS.find((m) => m.id === id);
}
