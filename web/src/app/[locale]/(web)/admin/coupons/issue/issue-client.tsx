'use client';

/**
 * C13 · /admin/coupons/issue — Dedicated bulk issue page.
 *
 * Features:
 *  - Select coupon template (shows full details)
 *  - Select member segment (all_active / dormant_90 / birthday_month)
 *  - Preview: count · value-per-head · total face-value commitment
 *  - Confirm → generates CPN-XXXXXX instances + audit entry
 *
 * RBAC guard applied in RSC parent.
 */

import { useState } from 'react';
import { ArrowLeft, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Link } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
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
  MOCK_COUPON_TEMPLATES,
  MOCK_COUPON_INSTANCES,
  MOCK_SEGMENTS,
  generateCouponCode,
  type CouponTemplate,
  type SegmentKey
} from '@/lib/fixtures/admin/coupons';
import { formatBps, formatCents } from '@/lib/money';

function renderValue(tpl: CouponTemplate, locale: 'zh-CN' | 'en'): string {
  if (tpl.kind === 'discount') return formatBps(tpl.value) + ' 折扣';
  return formatCents(tpl.value, locale) + ' 代金券';
}

export function IssueClient({ locale }: { locale: 'zh-CN' | 'en' }) {
  const [templateId, setTemplateId] = useState<string>(
    MOCK_COUPON_TEMPLATES.find((t) => t.active)?.id ?? ''
  );
  const [segmentKey, setSegmentKey] = useState<SegmentKey>('all_active');
  const [note, setNote] = useState('');
  const [auditKey, setAuditKey] = useState(0);
  const [done, setDone] = useState(false);
  const [issuedCount, setIssuedCount] = useState(0);

  const tpl = MOCK_COUPON_TEMPLATES.find((t) => t.id === templateId);
  const seg = MOCK_SEGMENTS.find((s) => s.key === segmentKey);
  const totalFaceValue = tpl && seg ? tpl.value * seg.count : 0;
  const canIssue = !!tpl?.active && !!seg;

  const handleIssue = () => {
    if (!tpl || !seg) return;

    const now = new Date();
    const expiry = new Date(now.getTime() + tpl.validityDays * 86_400_000);
    const preview = Math.min(seg.count, 3);

    for (let i = 0; i < preview; i++) {
      MOCK_COUPON_INSTANCES.unshift({
        id: `cpn_inst_issue_${Date.now()}_${i}`,
        templateId: tpl.id,
        templateName: tpl.name,
        couponCode: generateCouponCode(),
        kind: tpl.kind,
        value: tpl.value,
        thresholdCents: tpl.thresholdCents,
        status: 'active',
        issuedTo: `会员批量 ${i + 1} [mock]`,
        issuedAt: now.toISOString(),
        expiresAt: expiry.toISOString(),
        storeIssuedAt: '系统批量',
        note: note || `批量发放 · 分群：${seg.labelZh}`
      });
    }

    appendAudit(
      'coupon.bulk_issue',
      `批量发放 ${seg.count} 张「${tpl.name}」→ 分群「${seg.labelZh}」`
    );
    setIssuedCount(seg.count);
    setAuditKey((k) => k + 1);
    setDone(true);
    toast.success(`已发放 ${seg.count} 张 CPN-XXXXXX 优惠券`);
  };

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 py-6 lg:px-6">
      {/* ── Header ── */}
      <header className="flex items-center gap-3">
        <Button asChild variant="ghost" size="icon" className="size-8">
          <Link href="/admin/coupons">
            <ArrowLeft className="size-4" />
          </Link>
        </Button>
        <div>
          <h1 className="font-display text-2xl italic text-foreground">批量发放优惠券</h1>
          <p className="text-xs text-muted-foreground">选模板 · 选分群 · 一键发放</p>
        </div>
      </header>

      {done ? (
        /* ── Success state ── */
        <div className="flex flex-col items-center gap-5 rounded-md border border-border bg-card px-6 py-10 text-center">
          <div className="rounded-full bg-[color-mix(in_oklch,var(--color-success)_18%,var(--color-surface))] p-4">
            <Send
              className="size-8 text-[color-mix(in_oklch,var(--color-success)_70%,var(--color-foreground))]"
              aria-hidden
            />
          </div>
          <div className="space-y-1">
            <p className="font-display text-xl italic">发放成功</p>
            <p className="text-sm text-muted-foreground">
              已为 <strong>{issuedCount.toLocaleString()}</strong> 位会员发放优惠券
            </p>
          </div>
          <div className="flex gap-3">
            <Button
              variant="outline"
              onClick={() => {
                setDone(false);
                setNote('');
              }}
            >
              再次发放
            </Button>
            <Button asChild>
              <Link href="/admin/coupons">返回列表</Link>
            </Button>
          </div>
        </div>
      ) : (
        /* ── Form ── */
        <div className="flex flex-col gap-4">
          {/* Template selector */}
          <div className="rounded-md border border-border bg-card p-4 space-y-4">
            <div className="space-y-2">
              <Label>选择优惠券模板 *</Label>
              <Select value={templateId} onValueChange={setTemplateId}>
                <SelectTrigger>
                  <SelectValue placeholder="选择模板…" />
                </SelectTrigger>
                <SelectContent>
                  {MOCK_COUPON_TEMPLATES.map((t) => (
                    <SelectItem key={t.id} value={t.id} disabled={!t.active}>
                      {t.name}
                      {!t.active && ' （已停用）'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Template detail card */}
            {tpl && (
              <dl className="grid grid-cols-2 gap-3 rounded-md bg-accent/30 px-4 py-3 text-xs">
                <div>
                  <dt className="uppercase tracking-wide text-muted-foreground">类型</dt>
                  <dd className="mt-0.5">
                    <Badge variant="outline" className="text-xs">
                      {{ discount: '折扣券', voucher: '代金券', fixed: '固定价券' }[tpl.kind]}
                    </Badge>
                  </dd>
                </div>
                <div>
                  <dt className="uppercase tracking-wide text-muted-foreground">面值</dt>
                  <dd className="font-mono tabular-nums">{renderValue(tpl, locale)}</dd>
                </div>
                <div>
                  <dt className="uppercase tracking-wide text-muted-foreground">消费门槛</dt>
                  <dd className="font-mono tabular-nums">
                    {tpl.thresholdCents > 0 ? formatCents(tpl.thresholdCents, locale) : '无'}
                  </dd>
                </div>
                <div>
                  <dt className="uppercase tracking-wide text-muted-foreground">有效期</dt>
                  <dd className="tabular-nums">{tpl.validityDays} 天</dd>
                </div>
                <div>
                  <dt className="uppercase tracking-wide text-muted-foreground">已发 / 上限</dt>
                  <dd className="tabular-nums">
                    {tpl.issuedCount}
                    {tpl.maxIssueCount > 0 ? ` / ${tpl.maxIssueCount}` : ' / 不限'}
                  </dd>
                </div>
              </dl>
            )}
          </div>

          {/* Segment selector */}
          <div className="rounded-md border border-border bg-card p-4 space-y-4">
            <div className="space-y-2">
              <Label>目标分群 *</Label>
              <Select
                value={segmentKey}
                onValueChange={(v) => setSegmentKey(v as SegmentKey)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MOCK_SEGMENTS.map((s) => (
                    <SelectItem key={s.key} value={s.key}>
                      {s.labelZh} · {s.count.toLocaleString()} 人
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Segment cards */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {MOCK_SEGMENTS.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setSegmentKey(s.key)}
                  className={`rounded-md border px-3 py-3 text-left text-xs transition-colors ${
                    segmentKey === s.key
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-surface text-foreground hover:border-primary/50'
                  }`}
                >
                  <p className="font-semibold">{s.labelZh}</p>
                  <p className="mt-0.5 font-mono tabular-nums opacity-80">
                    {s.count.toLocaleString()} 人
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Note */}
          <div className="space-y-2">
            <Label htmlFor="issue-note">备注（可选）</Label>
            <Input
              id="issue-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例：周年庆优惠活动"
            />
          </div>

          {/* Preview summary */}
          {tpl && seg && (
            <div className="rounded-md border border-border bg-accent/20 px-4 py-4 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                发放预览
              </p>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">模板</dt>
                  <dd className="font-medium">{tpl.name}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">分群</dt>
                  <dd className="font-medium">{seg.labelZh}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">发放数量</dt>
                  <dd className="font-mono font-semibold tabular-nums">
                    {seg.count.toLocaleString()} 张
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">总面值承诺</dt>
                  <dd className="font-mono font-semibold tabular-nums text-warning">
                    {tpl.kind === 'discount'
                      ? `${formatBps(tpl.value)} × ${seg.count.toLocaleString()}`
                      : formatCents(totalFaceValue, locale)}
                  </dd>
                </div>
              </dl>
              <p className="text-xs text-muted-foreground">
                发放后每位会员将收到一张唯一 <span className="font-mono">CPN-XXXXXX</span> 码 ·
                有效期 {tpl.validityDays} 天
              </p>
            </div>
          )}

          {/* Submit */}
          <Button
            size="lg"
            className="w-full"
            disabled={!canIssue}
            onClick={handleIssue}
          >
            <Send className="mr-2 size-4" />
            确认发放 {seg ? `${seg.count.toLocaleString()} 张` : ''}
          </Button>
        </div>
      )}

      {/* ── Audit panel ── */}
      <AuditPanel refreshKey={auditKey} />
    </div>
  );
}
