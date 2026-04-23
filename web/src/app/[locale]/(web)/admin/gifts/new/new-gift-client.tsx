'use client';

/**
 * C13 · /admin/gifts/new — Create gift (template + immediate issue).
 *
 * Features:
 *  - Name / face value / expiry / entity selection
 *  - Live gift_code preview (GFT-XXXXXX format)
 *  - On submit: appends to MOCK_GIFT_INSTANCES + audit log + redirect hint
 *
 * RBAC guard applied in RSC parent.
 */

import { useState } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Link, useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { AuditPanel } from '@/components/admin/audit-panel';
import { appendAudit } from '@/lib/fixtures/admin/audit/log';
import {
  MOCK_GIFT_INSTANCES,
  MOCK_GIFT_TEMPLATES,
  generateGiftCode,
  type GiftTemplate
} from '@/lib/fixtures/admin/gifts';
import { formatCents, parseDollarsToCents } from '@/lib/money';

const ENTITY_OPTIONS: { id: string; name: string }[] = [
  { id: 'ent_dan_hana_001',  name: 'Dan Hana (Ion) Pte Ltd' },
  { id: 'ent_dan_hana_002',  name: 'Dan Hana (Orchard) Pte Ltd' },
  { id: 'ent_callista_001',  name: 'Callista Studio @ Spa Pte Ltd' },
  { id: 'ent_new_gen_101',   name: 'New Gen 101 Pte Ltd' },
  { id: 'ent_cleo_001',      name: 'Cleo Beauty Pte Ltd' }
];

interface Draft {
  name: string;
  faceValueDollars: string;
  validityDays: string;
  entityId: string;
  note: string;
}

const BLANK: Draft = {
  name: '',
  faceValueDollars: '50.00',
  validityDays: '180',
  entityId: ENTITY_OPTIONS[0]?.id ?? '',
  note: ''
};

export function NewGiftClient({ locale }: { locale: 'zh-CN' | 'en' }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>({ ...BLANK });
  const [previewCode, setPreviewCode] = useState(() => generateGiftCode());
  const [auditKey, setAuditKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const refreshCode = () => setPreviewCode(generateGiftCode());

  const faceValueCents = parseDollarsToCents(draft.faceValueDollars);
  const validityDays = Math.max(1, parseInt(draft.validityDays, 10) || 1);
  const entity = ENTITY_OPTIONS.find((e) => e.id === draft.entityId);

  const isValid = draft.name.trim().length > 0 && faceValueCents > 0 && !!entity;

  const handleSubmit = () => {
    if (!isValid || !entity) return;
    setSubmitting(true);

    const now = new Date();
    const expiry = new Date(now.getTime() + validityDays * 86_400_000);

    const newTpl: GiftTemplate = {
      id: `gft_tpl_${Date.now().toString(36)}`,
      name: draft.name.trim(),
      faceValueCents,
      validityDays,
      entityId: entity.id,
      entityName: entity.name,
      active: true,
      createdAt: now.toISOString()
    };

    // Push to module-level fixtures (mock persistence)
    MOCK_GIFT_TEMPLATES.push(newTpl);
    MOCK_GIFT_INSTANCES.unshift({
      id: `gft_inst_${Date.now().toString(36)}`,
      templateId: newTpl.id,
      templateName: newTpl.name,
      giftCode: previewCode,
      faceValueCents,
      status: 'active',
      issuedTo: '待发放 [mock]',
      issuedAt: now.toISOString(),
      expiresAt: expiry.toISOString(),
      entityName: entity.name,
      storeIssuedAt: '后台创建',
      note: draft.note || undefined
    });

    appendAudit('gift.create', `创建礼品「${newTpl.name}」· ${previewCode}`);
    setAuditKey((k) => k + 1);
    toast.success(`礼品已创建 · 码 ${previewCode}`);
    setSubmitting(false);

    // Redirect back to list after short delay
    setTimeout(() => router.push('/admin/gifts'), 800);
  };

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 py-6 lg:px-6">
      {/* ── Header ── */}
      <header className="flex items-center gap-3">
        <Button asChild variant="ghost" size="icon" className="size-8">
          <Link href="/admin/gifts">
            <ArrowLeft className="size-4" />
          </Link>
        </Button>
        <div>
          <h1 className="font-display text-2xl italic text-foreground">新建礼品</h1>
          <p className="text-xs text-muted-foreground">创建礼品模板并生成礼品码</p>
        </div>
      </header>

      {/* ── Form ── */}
      <div className="grid gap-4 rounded-md border border-border bg-card p-4">
        {/* Name */}
        <div className="space-y-2">
          <Label htmlFor="gift-name">礼品名称 *</Label>
          <Input
            id="gift-name"
            value={draft.name}
            onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
            placeholder="例：护发精华礼品卡 $50"
          />
        </div>

        {/* Face value */}
        <div className="space-y-2">
          <Label htmlFor="gift-value">面值（SGD）*</Label>
          <Input
            id="gift-value"
            inputMode="decimal"
            value={draft.faceValueDollars}
            onChange={(e) => setDraft((d) => ({ ...d, faceValueDollars: e.target.value }))}
            className="tabular-nums"
            placeholder="50.00"
          />
          {faceValueCents > 0 && (
            <p className="text-xs text-muted-foreground">
              = {formatCents(faceValueCents, locale)}
            </p>
          )}
        </div>

        {/* Validity */}
        <div className="space-y-2">
          <Label htmlFor="gift-validity">有效期（天）*</Label>
          <Input
            id="gift-validity"
            inputMode="numeric"
            value={draft.validityDays}
            onChange={(e) => setDraft((d) => ({ ...d, validityDays: e.target.value }))}
            className="tabular-nums"
            placeholder="180"
          />
        </div>

        {/* Entity */}
        <div className="space-y-2">
          <Label>发行法人（Entity）*</Label>
          <Select
            value={draft.entityId}
            onValueChange={(v) => setDraft((d) => ({ ...d, entityId: v }))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ENTITY_OPTIONS.map((e) => (
                <SelectItem key={e.id} value={e.id}>
                  {e.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Note */}
        <div className="space-y-2">
          <Label htmlFor="gift-note">备注（可选）</Label>
          <Input
            id="gift-note"
            value={draft.note}
            onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
            placeholder="例：生日礼品活动"
          />
        </div>
      </div>

      {/* ── Gift code preview ── */}
      <div className="flex flex-col gap-3 rounded-md border border-border bg-accent/30 px-4 py-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          礼品码预览
        </p>
        <div className="flex items-center gap-3">
          <span className="font-mono text-2xl font-bold tracking-widest text-foreground">
            {previewCode}
          </span>
          <Button size="icon" variant="ghost" className="size-8" onClick={refreshCode} title="刷新预览码">
            <RefreshCw className="size-4" />
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          格式：GFT-XXXXXX · 6 位大写字母数字 · 正式生成时唯一
        </p>
      </div>

      {/* ── Submit ── */}
      <div className="flex gap-3">
        <Button asChild variant="outline" className="flex-1">
          <Link href="/admin/gifts">取消</Link>
        </Button>
        <Button
          className="flex-1"
          disabled={!isValid || submitting}
          onClick={handleSubmit}
        >
          {submitting ? '创建中…' : '创建礼品'}
        </Button>
      </div>

      {/* ── Audit panel ── */}
      <AuditPanel refreshKey={auditKey} />
    </div>
  );
}
