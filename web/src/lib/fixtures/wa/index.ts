/**
 * WhatsApp fixtures — C3 · pre-backend mock.
 *
 * No real Meta Cloud API calls. All data is deterministic and generated
 * locally. The broadcast-send dialog shows a cost estimate but never POSTs
 * to Meta.
 *
 * PII rule: member mobile numbers stored here are masked at render via
 * maskMobile() — full numbers never logged to console.
 */

import { MOCK_MEMBERS } from '@/lib/fixtures/members';
import { storeName } from '@/lib/fixtures/stores';

// ─── Template types ──────────────────────────────────────────────────────────

export type WaTemplateCategory = 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
export type WaTemplateStatus = 'APPROVED' | 'PENDING' | 'REJECTED';

export interface WaTemplateComponent {
  type: 'HEADER' | 'BODY' | 'FOOTER' | 'BUTTONS';
  format?: 'TEXT' | 'IMAGE' | 'DOCUMENT';
  text?: string;
  buttons?: Array<{ type: string; text: string; url?: string }>;
}

export interface WaTemplate {
  id: string;
  name: string;
  displayName: string;
  category: WaTemplateCategory;
  status: WaTemplateStatus;
  language: string;
  components: WaTemplateComponent[];
  /** Variables extracted from body, e.g. ['{{1}}', '{{2}}'] */
  variables: string[];
  /** Estimated Meta cost per send (SGD cents) */
  costPerSendCents: number;
  createdAt: string;
  lastUsedAt?: string;
  sentCount: number;
}

// ─── Broadcast types ─────────────────────────────────────────────────────────

export type BroadcastStatus = 'draft' | 'scheduled' | 'sending' | 'sent' | 'failed';

export interface BroadcastRecipient {
  memberId: string;
  name: string;
  /** Masked mobile for display — never full number */
  maskedMobile: string;
}

export interface Broadcast {
  id: string;
  templateId: string;
  templateName: string;
  storeId: string;
  status: BroadcastStatus;
  recipientCount: number;
  sentCount: number;
  deliveredCount: number;
  readCount: number;
  failedCount: number;
  /** Estimated cost in SGD cents */
  estimatedCostCents: number;
  /** Actual cost after delivery — null until complete */
  actualCostCents: number | null;
  scheduledAt?: string;
  startedAt?: string;
  completedAt?: string;
  createdAt: string;
  createdByStaffName: string;
}

// ─── Conversation / message types ────────────────────────────────────────────

export type MsgDirection = 'in' | 'out';
export type MsgStatus = 'sent' | 'delivered' | 'read' | 'failed';
export type ConvoStatus = 'open' | 'resolved' | 'bot';

export interface WaMessage {
  id: string;
  conversationId: string;
  direction: MsgDirection;
  body: string;
  status: MsgStatus;
  senderName?: string; // operator name when direction=out
  ts: string;
}

export interface WaConversation {
  id: string;
  memberId: string;
  memberName: string;
  /** Masked mobile — never full number at fixture level */
  maskedMobile: string;
  storeId: string;
  assignedStaffName: string;
  status: ConvoStatus;
  lastMsgAt: string;
  lastMsgBody: string;
  unreadCount: number;
  messages?: WaMessage[];
}

// ─── Template fixtures ────────────────────────────────────────────────────────

export const MOCK_WA_TEMPLATES: WaTemplate[] = [
  {
    id: 'tpl_birthday_promo',
    name: 'birthday_promotion_v2',
    displayName: '生日优惠通知',
    category: 'MARKETING',
    status: 'APPROVED',
    language: 'zh_CN',
    components: [
      {
        type: 'HEADER',
        format: 'TEXT',
        text: '🎂 生日特惠专属你'
      },
      {
        type: 'BODY',
        text: '亲爱的 {{1}}，\n\n您的生日快到了！凭此消息到 {{2}} 门店，享受本月专属 8 折优惠。\n\n有效期至 {{3}}，欢迎预约。'
      },
      {
        type: 'FOOTER',
        text: 'Dan Hana Group · 不想收请回复 STOP'
      },
      {
        type: 'BUTTONS',
        buttons: [{ type: 'URL', text: '立即预约', url: 'https://salonosg.com/book' }]
      }
    ],
    variables: ['{{1}}', '{{2}}', '{{3}}'],
    costPerSendCents: 11,
    createdAt: '2026-01-10T09:00:00+08:00',
    lastUsedAt: '2026-04-18T14:22:00+08:00',
    sentCount: 1_840
  },
  {
    id: 'tpl_dormant_recall',
    name: 'dormant_recall_v1',
    displayName: '沉睡会员唤醒',
    category: 'MARKETING',
    status: 'APPROVED',
    language: 'zh_CN',
    components: [
      {
        type: 'HEADER',
        format: 'TEXT',
        text: '好久不见，{{1}} 👋'
      },
      {
        type: 'BODY',
        text: '{{1}}，您已有 {{2}} 天未到 {{3}} 了，我们很想念您！\n\n您的卡金余额还有 {{4}}，回来消费还有专属优惠等您。'
      },
      {
        type: 'FOOTER',
        text: 'Dan Hana · 不想收请回复 STOP'
      }
    ],
    variables: ['{{1}}', '{{2}}', '{{3}}', '{{4}}'],
    costPerSendCents: 11,
    createdAt: '2026-02-03T10:15:00+08:00',
    lastUsedAt: '2026-04-10T11:00:00+08:00',
    sentCount: 620
  },
  {
    id: 'tpl_topup_confirm',
    name: 'topup_confirmation_v1',
    displayName: '充值成功通知',
    category: 'UTILITY',
    status: 'APPROVED',
    language: 'zh_CN',
    components: [
      {
        type: 'BODY',
        text: '{{1}} 您好，您已成功充值 {{2}}，赠送卡金 {{3}}，当前余额 {{4}}。\n\n感谢您选择 {{5}}！'
      }
    ],
    variables: ['{{1}}', '{{2}}', '{{3}}', '{{4}}', '{{5}}'],
    costPerSendCents: 5,
    createdAt: '2026-01-08T08:00:00+08:00',
    lastUsedAt: '2026-04-21T16:44:00+08:00',
    sentCount: 3_220
  },
  {
    id: 'tpl_appointment_reminder',
    name: 'appointment_reminder_v1',
    displayName: '预约提醒',
    category: 'UTILITY',
    status: 'APPROVED',
    language: 'zh_CN',
    components: [
      {
        type: 'BODY',
        text: '{{1}}，提醒您明天 {{2}} 在 {{3}} 有预约，服务员工 {{4}}。\n\n如需取消请提前 2 小时告知。'
      }
    ],
    variables: ['{{1}}', '{{2}}', '{{3}}', '{{4}}'],
    costPerSendCents: 5,
    createdAt: '2026-01-15T09:30:00+08:00',
    lastUsedAt: '2026-04-22T08:00:00+08:00',
    sentCount: 5_640
  },
  {
    id: 'tpl_vip_upgrade',
    name: 'vip_tier_upgrade_v1',
    displayName: 'VIP 升级通知',
    category: 'MARKETING',
    status: 'APPROVED',
    language: 'zh_CN',
    components: [
      {
        type: 'HEADER',
        format: 'TEXT',
        text: '🌟 恭喜升级 VIP！'
      },
      {
        type: 'BODY',
        text: '{{1}}，您已累计消费 {{2}}，成功升级为 VIP 会员！\n\n专属优惠、优先预约通道现已开启。'
      }
    ],
    variables: ['{{1}}', '{{2}}'],
    costPerSendCents: 11,
    createdAt: '2026-02-20T11:00:00+08:00',
    lastUsedAt: '2026-03-30T14:11:00+08:00',
    sentCount: 280
  },
  {
    id: 'tpl_complaint_ack',
    name: 'complaint_acknowledgement_v1',
    displayName: '投诉受理确认',
    category: 'UTILITY',
    status: 'APPROVED',
    language: 'zh_CN',
    components: [
      {
        type: 'BODY',
        text: '{{1}} 您好，我们已收到您于 {{2}} 提交的反馈（编号 {{3}}），将在 24 小时内与您联系，感谢您的耐心等待。'
      }
    ],
    variables: ['{{1}}', '{{2}}', '{{3}}'],
    costPerSendCents: 5,
    createdAt: '2026-03-01T09:00:00+08:00',
    lastUsedAt: '2026-04-20T10:30:00+08:00',
    sentCount: 88
  }
];

// ─── Broadcast fixtures ───────────────────────────────────────────────────────

export const MOCK_BROADCASTS: Broadcast[] = [
  {
    id: 'bc_001',
    templateId: 'tpl_birthday_promo',
    templateName: '生日优惠通知',
    storeId: 'store_dan_hana_ion',
    status: 'sent',
    recipientCount: 120,
    sentCount: 120,
    deliveredCount: 116,
    readCount: 94,
    failedCount: 4,
    estimatedCostCents: 1_320,
    actualCostCents: 1_276,
    startedAt: '2026-04-18T14:00:00+08:00',
    completedAt: '2026-04-18T14:22:00+08:00',
    createdAt: '2026-04-18T13:50:00+08:00',
    createdByStaffName: 'Amy Tan'
  },
  {
    id: 'bc_002',
    templateId: 'tpl_dormant_recall',
    templateName: '沉睡会员唤醒',
    storeId: 'all',
    status: 'sent',
    recipientCount: 85,
    sentCount: 85,
    deliveredCount: 82,
    readCount: 61,
    failedCount: 3,
    estimatedCostCents: 935,
    actualCostCents: 902,
    startedAt: '2026-04-10T11:00:00+08:00',
    completedAt: '2026-04-10T11:18:00+08:00',
    createdAt: '2026-04-10T10:50:00+08:00',
    createdByStaffName: 'Rachel Lim'
  },
  {
    id: 'bc_003',
    templateId: 'tpl_vip_upgrade',
    templateName: 'VIP 升级通知',
    storeId: 'store_dan_hana_suntec',
    status: 'scheduled',
    recipientCount: 42,
    sentCount: 0,
    deliveredCount: 0,
    readCount: 0,
    failedCount: 0,
    estimatedCostCents: 462,
    actualCostCents: null,
    scheduledAt: '2026-04-25T10:00:00+08:00',
    createdAt: '2026-04-22T16:30:00+08:00',
    createdByStaffName: 'Rachel Lim'
  },
  {
    id: 'bc_004',
    templateId: 'tpl_birthday_promo',
    templateName: '生日优惠通知',
    storeId: 'store_dan_hana_tampines',
    status: 'failed',
    recipientCount: 28,
    sentCount: 8,
    deliveredCount: 8,
    readCount: 4,
    failedCount: 20,
    estimatedCostCents: 308,
    actualCostCents: 88,
    startedAt: '2026-04-15T09:00:00+08:00',
    completedAt: '2026-04-15T09:05:00+08:00',
    createdAt: '2026-04-15T08:50:00+08:00',
    createdByStaffName: 'Priya Raj'
  },
  {
    id: 'bc_005',
    templateId: 'tpl_dormant_recall',
    templateName: '沉睡会员唤醒',
    storeId: 'store_dan_hana_jurong',
    status: 'sending',
    recipientCount: 55,
    sentCount: 30,
    deliveredCount: 29,
    readCount: 18,
    failedCount: 1,
    estimatedCostCents: 605,
    actualCostCents: null,
    startedAt: '2026-04-22T15:30:00+08:00',
    createdAt: '2026-04-22T15:20:00+08:00',
    createdByStaffName: 'Serena Goh'
  }
];

// ─── Conversation fixtures ────────────────────────────────────────────────────

/** Build masked mobile from full number (consistent with PII rule) */
function maskFull(mobile: string): string {
  const d = mobile.replace(/\D/g, '');
  return `+65 **** ${d.slice(-4)}`;
}

function makeMessages(convId: string, memberName: string): WaMessage[] {
  return [
    {
      id: `msg_${convId}_1`,
      conversationId: convId,
      direction: 'in',
      body: `您好，我想问一下我的预约情况`,
      status: 'read',
      ts: '2026-04-20T10:12:00+08:00'
    },
    {
      id: `msg_${convId}_2`,
      conversationId: convId,
      direction: 'out',
      body: `您好 ${memberName}！您下周三下午 2 点有预约，服务员工 Amy Tan。请问还有其他问题吗？`,
      status: 'read',
      senderName: 'Amy Tan',
      ts: '2026-04-20T10:15:00+08:00'
    },
    {
      id: `msg_${convId}_3`,
      conversationId: convId,
      direction: 'in',
      body: `好的谢谢！我想改到周四可以吗`,
      status: 'read',
      ts: '2026-04-20T10:18:00+08:00'
    },
    {
      id: `msg_${convId}_4`,
      conversationId: convId,
      direction: 'out',
      body: `当然可以，我帮您改到周四 2 点，确认后会发短信通知您。`,
      status: 'delivered',
      senderName: 'Amy Tan',
      ts: '2026-04-20T10:21:00+08:00'
    }
  ];
}

export const MOCK_WA_CONVERSATIONS: WaConversation[] = MOCK_MEMBERS.slice(0, 12).map((m, i) => {
  const convId = `conv_${m.id}`;
  const isRecent = i < 5;
  const statuses: ConvoStatus[] = ['open', 'open', 'resolved', 'open', 'bot', 'resolved', 'open', 'resolved', 'open', 'open', 'resolved', 'open'];
  return {
    id: convId,
    memberId: m.id,
    memberName: m.name,
    maskedMobile: maskFull(m.mobile),
    storeId: m.storeId,
    assignedStaffName: m.staffName,
    status: statuses[i % statuses.length]!,
    lastMsgAt: isRecent
      ? `2026-04-${20 + i}T${10 + i}:${10 + i * 3}:00+08:00`
      : `2026-04-${10 + i}T14:00:00+08:00`,
    lastMsgBody: i % 3 === 0
      ? '好的谢谢！我想改到周四可以吗'
      : i % 3 === 1
        ? '您好，我想问一下我的预约情况'
        : '收到，感谢您的光临！',
    unreadCount: i < 4 && i % 2 === 0 ? (i + 1) : 0,
    messages: makeMessages(convId, m.name)
  };
});

// ─── Broadcast recipient preview (sample 5 per broadcast) ────────────────────

export function getBroadcastRecipients(broadcastId: string): BroadcastRecipient[] {
  const bc = MOCK_BROADCASTS.find((b) => b.id === broadcastId);
  if (!bc) return [];
  return MOCK_MEMBERS.slice(0, 5).map((m) => ({
    memberId: m.id,
    name: m.name,
    maskedMobile: maskFull(m.mobile)
  }));
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

export function getTemplate(id: string): WaTemplate | undefined {
  return MOCK_WA_TEMPLATES.find((t) => t.id === id);
}

export function getConversation(id: string): WaConversation | undefined {
  return MOCK_WA_CONVERSATIONS.find((c) => c.id === id);
}

export function storeLabelForBroadcast(storeId: string): string {
  if (storeId === 'all') return '全部门店';
  return storeName(storeId);
}
