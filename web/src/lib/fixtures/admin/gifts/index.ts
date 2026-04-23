/**
 * C13 · Gift Admin — fixture data.
 *
 * Four domain types:
 *   GiftTemplate  — defines a named gift (face value / expiry / entity)
 *   GiftInstance  — an issued gift card with a unique GFT-XXXXXX code
 *
 * Code format: GFT-XXXXXX (uppercase alphanumeric 6-char suffix).
 * Code alphabet: A-Z0-9 (no O/0 ambiguity in production — here we skip for
 * simplicity since these are mock codes).
 *
 * All amounts BIGINT cents · SGD.
 */

export type GiftStatus = 'active' | 'redeemed' | 'revoked';

export interface GiftTemplate {
  id: string;
  name: string;
  /** face value in cents */
  faceValueCents: number;
  /** validity in days from issue date */
  validityDays: number;
  /** which Pte Ltd entity issues this gift */
  entityId: string;
  entityName: string;
  active: boolean;
  createdAt: string;
}

export interface GiftInstance {
  id: string;
  templateId: string;
  templateName: string;
  /** GFT-XXXXXX */
  giftCode: string;
  faceValueCents: number;
  status: GiftStatus;
  /** member mock label — no real PII */
  issuedTo: string;
  issuedAt: string;
  expiresAt: string;
  redeemedAt?: string;
  revokedAt?: string;
  entityName: string;
  storeIssuedAt: string;
  note?: string;
}

// ─── Mock templates ─────────────────────────────────────────────────────────

export const MOCK_GIFT_TEMPLATES: GiftTemplate[] = [
  {
    id: 'gft_tpl_001',
    name: '护发精华礼品卡 $50',
    faceValueCents: 5000,
    validityDays: 180,
    entityId: 'ent_dan_hana_001',
    entityName: 'Dan Hana (Ion) Pte Ltd',
    active: true,
    createdAt: '2026-04-01T09:00:00+08:00'
  },
  {
    id: 'gft_tpl_002',
    name: '贵宾护理礼品卡 $100',
    faceValueCents: 10000,
    validityDays: 365,
    entityId: 'ent_dan_hana_002',
    entityName: 'Dan Hana (Orchard) Pte Ltd',
    active: true,
    createdAt: '2026-04-05T10:30:00+08:00'
  },
  {
    id: 'gft_tpl_003',
    name: '周年礼品卡 $200',
    faceValueCents: 20000,
    validityDays: 365,
    entityId: 'ent_callista_001',
    entityName: 'Callista Studio @ Spa Pte Ltd',
    active: true,
    createdAt: '2026-04-10T14:00:00+08:00'
  },
  {
    id: 'gft_tpl_004',
    name: '员工奖励礼品卡 $30',
    faceValueCents: 3000,
    validityDays: 90,
    entityId: 'ent_new_gen_101',
    entityName: 'New Gen 101 Pte Ltd',
    active: false,
    createdAt: '2026-03-15T08:00:00+08:00'
  }
];

// ─── Mock instances ──────────────────────────────────────────────────────────

export const MOCK_GIFT_INSTANCES: GiftInstance[] = [
  {
    id: 'gft_inst_001',
    templateId: 'gft_tpl_001',
    templateName: '护发精华礼品卡 $50',
    giftCode: 'GFT-A1B2C3',
    faceValueCents: 5000,
    status: 'active',
    issuedTo: '会员 A [mock]',
    issuedAt: '2026-04-22T10:00:00+08:00',
    expiresAt: '2026-10-22T23:59:59+08:00',
    entityName: 'Dan Hana (Ion) Pte Ltd',
    storeIssuedAt: '牛车水店',
    note: '生日礼品'
  },
  {
    id: 'gft_inst_002',
    templateId: 'gft_tpl_002',
    templateName: '贵宾护理礼品卡 $100',
    giftCode: 'GFT-X9Y8Z7',
    faceValueCents: 10000,
    status: 'redeemed',
    issuedTo: '会员 B [mock]',
    issuedAt: '2026-03-10T11:00:00+08:00',
    expiresAt: '2027-03-10T23:59:59+08:00',
    redeemedAt: '2026-04-15T15:30:00+08:00',
    entityName: 'Dan Hana (Orchard) Pte Ltd',
    storeIssuedAt: '乌节路店',
    note: '新客礼遇'
  },
  {
    id: 'gft_inst_003',
    templateId: 'gft_tpl_001',
    templateName: '护发精华礼品卡 $50',
    giftCode: 'GFT-M3N4P5',
    faceValueCents: 5000,
    status: 'revoked',
    issuedTo: '会员 C [mock]',
    issuedAt: '2026-02-01T09:00:00+08:00',
    expiresAt: '2026-07-31T23:59:59+08:00',
    revokedAt: '2026-03-01T10:00:00+08:00',
    entityName: 'Dan Hana (Ion) Pte Ltd',
    storeIssuedAt: '牛车水店',
    note: '客户申请作废'
  },
  {
    id: 'gft_inst_004',
    templateId: 'gft_tpl_003',
    templateName: '周年礼品卡 $200',
    giftCode: 'GFT-Q7R8S9',
    faceValueCents: 20000,
    status: 'active',
    issuedTo: '张三 [mock]',
    issuedAt: '2026-04-20T14:00:00+08:00',
    expiresAt: '2027-04-20T23:59:59+08:00',
    entityName: 'Callista Studio @ Spa Pte Ltd',
    storeIssuedAt: '淡滨尼店'
  },
  {
    id: 'gft_inst_005',
    templateId: 'gft_tpl_002',
    templateName: '贵宾护理礼品卡 $100',
    giftCode: 'GFT-T1U2V3',
    faceValueCents: 10000,
    status: 'active',
    issuedTo: '会员 D [mock]',
    issuedAt: '2026-04-23T09:00:00+08:00',
    expiresAt: '2027-04-23T23:59:59+08:00',
    entityName: 'Dan Hana (Orchard) Pte Ltd',
    storeIssuedAt: '乌节路店'
  }
];

// ─── Code generator ─────────────────────────────────────────────────────────

const GIFT_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generate a unique GFT-XXXXXX code (6 chars from alphabet above).
 * In production, uniqueness is guaranteed by the DB unique constraint.
 * Here we seed from Date.now for demo determinism.
 */
export function generateGiftCode(): string {
  const chars: string[] = [];
  let seed = Date.now();
  for (let i = 0; i < 6; i++) {
    seed = (seed * 1664525 + 1013904223) & 0xffffffff;
    const idx = Math.abs(seed) % GIFT_CODE_ALPHABET.length;
    chars.push(GIFT_CODE_ALPHABET[idx] ?? 'A');
  }
  return `GFT-${chars.join('')}`;
}
