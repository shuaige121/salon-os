'use client';

/**
 * C13 · /admin/coupons — Coupon template list + new + bulk issue + revoke instances.
 *
 * RBAC guard: requireAnyOf(['coupon.create','gift.create'])
 *
 * C8-C (2026-04-24): migrated `requireAnyOf` from the mock fixture to the
 * canonical `@/lib/permissions` module. Permission keys (`coupon.create`,
 * `gift.create`) now resolve against the shared PERMISSIONS map.
 *
 * P5-B3 (2026-04-24): swap local `setTemplates` + `MOCK_COUPON_TEMPLATES`
 * mutation for real POST/PATCH/DELETE against /api/coupons via TanStack hooks
 * (`useCoupons`, `useCreateCoupon`, `useUpdateCoupon`). The UI shape is
 * preserved verbatim — the template table now reads from `data?.items ?? []`
 * and mutations use async callbacks that invalidate the list on success.
 * Instance-level operations (revoke, bulk issue) still use the MOCK fixture
 * because instance persistence is out of scope for this contract (pending
 * `mkt_coupon_instances` table in a follow-up).
 *
 * Mobile-first · zh-CN · no new dependencies.
 */

import { useCallback, useMemo, useState } from 'react';
import { Coins, Plus, Search, Slash } from 'lucide-react';
import { toast } from 'sonner';
import { Link } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { AccessDenied } from '@/components/admin/access-denied';
import { AuditPanel } from '@/components/admin/audit-panel';
import { requireAnyOf } from '@/lib/permissions';
import { appendAudit } from '@/lib/fixtures/admin/audit/log';
import {
  MOCK_COUPON_INSTANCES,
  MOCK_SEGMENTS,
  generateCouponCode,
  type CouponInstance,
  type CouponTemplateKind,
  type SegmentKey
} from '@/lib/fixtures/admin/coupons';
import {
  useCoupons,
  useCreateCoupon,
  useUpdateCoupon,
  type CouponRow
} from '@/hooks/use-coupons';
import { formatBps, formatCents, parseDollarsToCents } from '@/lib/money';
import type { Role } from '@salon-os/shared';

// ─── Helpers ─────────────────────────────────────────────────────────────────
//
// Post P5-B3: the row type is now `CouponRow` (wire shape from /api/coupons)
// where `value_cents` / `threshold_cents` are BIGINT-as-string and `name_zh`
// replaces `name`. `renderValue` + `parseValueString` absorb the wire-side
// conversion so the existing UI logic doesn't have to care.

function renderValue(tpl: CouponRow, locale: 'zh-CN' | 'en'): string {
  const v = Number(tpl.value_cents);
  if (tpl.kind === 'discount') return formatBps(v) + ' 折扣';
  if (tpl.kind === 'voucher') return formatCents(v, locale) + ' 代金券';
  return formatCents(v, locale) + ' 固定价';
}

type DraftTpl = {
  id?: string;
  name: string;
  kind: CouponTemplateKind;
  valueDollars: string;
  thresholdDollars: string;
  validityDays: string;
  maxIssueCount: string;
};

const BLANK_TPL: DraftTpl = {
  name: '',
  kind: 'voucher',
  valueDollars: '20.00',
  thresholdDollars: '50.00',
  validityDays: '30',
  maxIssueCount: '0'
};

// ─── Component ───────────────────────────────────────────────────────────────

export function CouponsAdminClient({
  role,
  locale
}: {
  role: Role;
  locale: 'zh-CN' | 'en';
}) {
  if (!requireAnyOf(['coupon.create', 'gift.create'], role)) {
    return <AccessDenied />;
  }
  return <CouponsAdminContent role={role} locale={locale} />;
}

function CouponsAdminContent({
  role,
  locale
}: {
  role: Role;
  locale: 'zh-CN' | 'en';
}) {
  void role;

  // P5-B3 · templates come from D1 via /api/coupons. Instances still on mock
  // fixture until `mkt_coupon_instances` lands in a follow-up contract.
  const couponsQuery = useCoupons({ status: 'all' });
  const createMutation = useCreateCoupon();
  const updateMutation = useUpdateCoupon();

  const templates = useMemo<CouponRow[]>(
    () => couponsQuery.data?.items ?? [],
    [couponsQuery.data]
  );

  const [instances, setInstances] = useState<CouponInstance[]>(() => [...MOCK_COUPON_INSTANCES]);
  const [search, setSearch] = useState('');
  const [tplDraft, setTplDraft] = useState<DraftTpl | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<CouponInstance | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkTemplateId, setBulkTemplateId] = useState<string>('');
  const [bulkSegment, setBulkSegment] = useState<SegmentKey>('all_active');
  const [bulkNote, setBulkNote] = useState('');
  const [auditKey, setAuditKey] = useState(0);
  const bumpAudit = useCallback(() => setAuditKey((k) => k + 1), []);

  const filteredTemplates = useMemo(
    () =>
      templates.filter((t) =>
        t.name_zh.toLowerCase().includes(search.trim().toLowerCase())
      ),
    [templates, search]
  );

  // ── Template create / edit ──────────────────────────────────────────────

  const saveTpl = async () => {
    if (!tplDraft) return;
    if (!tplDraft.name.trim()) {
      toast.error('模板名称必填');
      return;
    }

    let value: number;
    if (tplDraft.kind === 'discount') {
      // Expect input as percentage e.g. "10" for 10 折 = 1000 bps
      value = Math.round(parseFloat(tplDraft.valueDollars) * 100) || 0;
    } else {
      value = parseDollarsToCents(tplDraft.valueDollars);
    }

    try {
      if (tplDraft.id) {
        await updateMutation.mutateAsync({
          id: tplDraft.id,
          patch: {
            name_zh: tplDraft.name.trim(),
            kind: tplDraft.kind,
            value_cents: value,
            threshold_cents: parseDollarsToCents(tplDraft.thresholdDollars),
            validity_days: parseInt(tplDraft.validityDays, 10) || 30,
            usage_limit: parseInt(tplDraft.maxIssueCount, 10) || 0
          }
        });
        appendAudit('coupon.update', `更新优惠券模板「${tplDraft.name.trim()}」`);
        bumpAudit();
        toast.success('模板已更新');
      } else {
        const created = await createMutation.mutateAsync({
          name_zh: tplDraft.name.trim(),
          kind: tplDraft.kind,
          value_cents: value,
          threshold_cents: parseDollarsToCents(tplDraft.thresholdDollars),
          validity_days: parseInt(tplDraft.validityDays, 10) || 30,
          usage_limit: parseInt(tplDraft.maxIssueCount, 10) || 0,
          active: true
        });
        appendAudit('coupon.create', `创建优惠券模板「${created.name_zh}」`);
        bumpAudit();
        toast.success('模板已创建');
      }
      setTplDraft(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '保存失败';
      toast.error(msg);
    }
  };

  // ── Revoke instance ─────────────────────────────────────────────────────

  const handleRevoke = () => {
    if (!revokeTarget) return;
    setInstances((prev) =>
      prev.map((c) =>
        c.id === revokeTarget.id
          ? { ...c, status: 'revoked', revokedAt: new Date().toISOString() }
          : c
      )
    );
    appendAudit('coupon.revoke', `作废券码 ${revokeTarget.couponCode}（${revokeTarget.issuedTo}）`);
    bumpAudit();
    toast.success(`已作废 ${revokeTarget.couponCode}`);
    setRevokeTarget(null);
  };

  // ── Bulk issue ──────────────────────────────────────────────────────────

  const handleBulkIssue = () => {
    const tpl = templates.find((t) => t.id === bulkTemplateId);
    const seg = MOCK_SEGMENTS.find((s) => s.key === bulkSegment);
    if (!tpl || !seg) return;

    const now = new Date();
    const expiry = new Date(now.getTime() + tpl.validity_days * 86_400_000);
    const preview = Math.min(seg.count, 3);

    // NOTE P5-B3: bulk-issue is still mock-only. Template-level `issued_count`
    // bump requires the future `mkt_coupon_instances` table + a server-side
    // increment endpoint (so concurrent issuances stay consistent). For now
    // we just generate the preview instances in local state + audit log.
    const newInstances: CouponInstance[] = Array.from({ length: preview }).map((_, i) => ({
      id: `cpn_inst_bulk_${Date.now()}_${i}`,
      templateId: tpl.id,
      templateName: tpl.name_zh,
      couponCode: generateCouponCode(),
      kind: tpl.kind,
      value: Number(tpl.value_cents),
      thresholdCents: Number(tpl.threshold_cents),
      status: 'active' as const,
      issuedTo: `会员批量 ${i + 1} [mock]`,
      issuedAt: now.toISOString(),
      expiresAt: expiry.toISOString(),
      storeIssuedAt: '系统批量',
      note: bulkNote || `批量发放 · 分群：${seg.labelZh}`
    }));

    setInstances((prev) => [...newInstances, ...prev]);

    appendAudit(
      'coupon.bulk_issue',
      `批量发放 ${seg.count} 张「${tpl.name_zh}」→ 分群「${seg.labelZh}」`
    );
    bumpAudit();
    toast.success(`已批量发放 ${seg.count} 张（预览 ${preview} 张）`);
    setBulkOpen(false);
  };

  // ── Active instances count ──────────────────────────────────────────────

  const activeInstances = useMemo(
    () => instances.filter((c) => c.status === 'active'),
    [instances]
  );

  return (
    <div className="flex flex-col gap-5 px-4 py-6 lg:px-6">
      {/* ── Header ── */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-3xl italic text-foreground lg:text-4xl">优惠券管理</h1>
          <p className="text-sm text-muted-foreground">
            模板 {templates.length} 条 · 有效券 {activeInstances.length} 张 · CPN-XXXXXX 格式
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setTplDraft({ ...BLANK_TPL })}>
            <Plus className="mr-1 size-4" />
            新建模板
          </Button>
          <Button size="sm" onClick={() => setBulkOpen(true)}>
            <Coins className="mr-1 size-4" />
            批量发放
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/admin/coupons/issue">发放页</Link>
          </Button>
        </div>
      </header>

      {/* ── Search ── */}
      <div className="flex items-center gap-3 rounded-md border border-border bg-surface/50 px-3 py-2">
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="搜索模板名"
          className="border-0 p-0 shadow-none focus-visible:ring-0"
        />
      </div>

      {/* ── Template table ── */}
      <div>
        <h2 className="mb-2 text-sm font-semibold text-foreground">优惠券模板</h2>
        <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>模板名</TableHead>
                <TableHead>类型</TableHead>
                <TableHead className="text-right">面值</TableHead>
                <TableHead className="text-right">门槛</TableHead>
                <TableHead className="text-right">有效期</TableHead>
                <TableHead className="text-right">发放</TableHead>
                <TableHead>状态</TableHead>
                <TableHead className="w-0 text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredTemplates.map((t) => {
                const thresholdN = Number(t.threshold_cents);
                const valueN = Number(t.value_cents);
                return (
                <TableRow key={t.id}>
                  <TableCell className="font-medium">{t.name_zh}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{kindLabel(t.kind)}</Badge>
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {renderValue(t, locale)}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {thresholdN > 0 ? formatCents(thresholdN, locale) : '—'}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{t.validity_days} 天</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {t.issued_count}
                    {t.usage_limit > 0 && (
                      <span className="text-muted-foreground">/{t.usage_limit}</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={t.active ? 'success' : 'default'}>
                      {t.active ? '启用' : '停用'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-8"
                      onClick={() =>
                        setTplDraft({
                          id: t.id,
                          name: t.name_zh,
                          kind: t.kind,
                          valueDollars: String(valueN / 100),
                          thresholdDollars: String(thresholdN / 100),
                          validityDays: String(t.validity_days),
                          maxIssueCount: String(t.usage_limit)
                        })
                      }
                    >
                      <Coins className="size-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
                );
              })}
              {filteredTemplates.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                    {couponsQuery.isLoading ? '加载中…' : '暂无模板'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {/* Mobile cards */}
        <ul className="flex flex-col gap-3 md:hidden">
          {filteredTemplates.map((t) => (
            <li
              key={t.id}
              className="flex flex-col gap-2 rounded-md border border-border bg-card p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-foreground">{t.name_zh}</span>
                <Badge variant={t.active ? 'success' : 'default'}>
                  {t.active ? '启用' : '停用'}
                </Badge>
              </div>
              <dl className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <dt className="uppercase tracking-wide text-muted-foreground">类型</dt>
                  <dd>{kindLabel(t.kind)}</dd>
                </div>
                <div>
                  <dt className="uppercase tracking-wide text-muted-foreground">面值</dt>
                  <dd className="font-mono tabular-nums">{renderValue(t, locale)}</dd>
                </div>
                <div>
                  <dt className="uppercase tracking-wide text-muted-foreground">已发</dt>
                  <dd className="tabular-nums">
                    {t.issued_count}
                    {t.usage_limit > 0 && `/${t.usage_limit}`}
                  </dd>
                </div>
                <div>
                  <dt className="uppercase tracking-wide text-muted-foreground">有效期</dt>
                  <dd className="tabular-nums">{t.validity_days} 天</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      </div>

      {/* ── Active instances section ── */}
      <div>
        <h2 className="mb-2 text-sm font-semibold text-foreground">已发放优惠券（有效）</h2>
        <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>券码</TableHead>
                <TableHead>模板</TableHead>
                <TableHead>发放对象</TableHead>
                <TableHead>到期</TableHead>
                <TableHead>状态</TableHead>
                <TableHead className="w-0 text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activeInstances.slice(0, 10).map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-mono text-sm">{c.couponCode}</TableCell>
                  <TableCell className="max-w-[140px] truncate">{c.templateName}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{c.issuedTo}</TableCell>
                  <TableCell className="tabular-nums">{c.expiresAt.slice(0, 10)}</TableCell>
                  <TableCell>
                    <Badge variant="success">有效</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-8 text-muted-foreground hover:text-danger"
                      onClick={() => setRevokeTarget(c)}
                      title="作废"
                    >
                      <Slash className="size-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {activeInstances.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                    暂无有效优惠券
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          {activeInstances.length > 10 && (
            <p className="mt-2 text-center text-xs text-muted-foreground">
              显示前 10 / 共 {activeInstances.length} 张
            </p>
          )}
        </div>
      </div>

      {/* ── Template edit / create dialog ── */}
      <Dialog open={tplDraft !== null} onOpenChange={(o) => !o && setTplDraft(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{tplDraft?.id ? '编辑模板' : '新建优惠券模板'}</DialogTitle>
            <DialogDescription>定义优惠券规则 · 批量发放时选择此模板</DialogDescription>
          </DialogHeader>
          {tplDraft && (
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2 space-y-2">
                <Label>模板名称 *</Label>
                <Input
                  value={tplDraft.name}
                  onChange={(e) => setTplDraft((d) => d && { ...d, name: e.target.value })}
                  placeholder="例：新客优惠券 $20"
                />
              </div>
              <div className="space-y-2">
                <Label>类型</Label>
                <Select
                  value={tplDraft.kind}
                  onValueChange={(v) =>
                    setTplDraft((d) => d && { ...d, kind: v as CouponTemplateKind })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="voucher">代金券（SGD off）</SelectItem>
                    <SelectItem value="discount">折扣券（% off）</SelectItem>
                    <SelectItem value="fixed">固定价券</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>
                  {tplDraft.kind === 'discount' ? '折扣率（如 10 = 1000 bps = 9折）' : '面值（SGD）'}
                </Label>
                <Input
                  value={tplDraft.valueDollars}
                  inputMode="decimal"
                  onChange={(e) => setTplDraft((d) => d && { ...d, valueDollars: e.target.value })}
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-2">
                <Label>最低消费门槛（SGD，0=无）</Label>
                <Input
                  value={tplDraft.thresholdDollars}
                  inputMode="decimal"
                  onChange={(e) =>
                    setTplDraft((d) => d && { ...d, thresholdDollars: e.target.value })
                  }
                  className="tabular-nums"
                  placeholder="0.00"
                />
              </div>
              <div className="space-y-2">
                <Label>有效期（天）</Label>
                <Input
                  value={tplDraft.validityDays}
                  inputMode="numeric"
                  onChange={(e) =>
                    setTplDraft((d) => d && { ...d, validityDays: e.target.value })
                  }
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-2">
                <Label>最大发放数（0=不限）</Label>
                <Input
                  value={tplDraft.maxIssueCount}
                  inputMode="numeric"
                  onChange={(e) =>
                    setTplDraft((d) => d && { ...d, maxIssueCount: e.target.value })
                  }
                  className="tabular-nums"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setTplDraft(null)}>
              取消
            </Button>
            <Button onClick={saveTpl}>保存</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Revoke dialog ── */}
      <Dialog open={revokeTarget !== null} onOpenChange={(o) => !o && setRevokeTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>确认作废优惠券？</DialogTitle>
            <DialogDescription>
              即将作废{' '}
              <span className="font-mono font-semibold">{revokeTarget?.couponCode}</span>，作废后无法恢复。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRevokeTarget(null)}>
              取消
            </Button>
            <Button variant="destructive" onClick={handleRevoke}>
              确认作废
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Bulk issue dialog ── */}
      <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>批量发放优惠券</DialogTitle>
            <DialogDescription>选择模板和目标分群 · 为每位会员生成唯一券码</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="space-y-2">
              <Label>优惠券模板</Label>
              <Select value={bulkTemplateId} onValueChange={setBulkTemplateId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {templates.filter((t) => t.active === 1).map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name_zh}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>目标分群</Label>
              <Select
                value={bulkSegment}
                onValueChange={(v) => setBulkSegment(v as SegmentKey)}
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
            <div className="space-y-2">
              <Label>备注（可选）</Label>
              <Input
                value={bulkNote}
                onChange={(e) => setBulkNote(e.target.value)}
                placeholder="例：周年庆活动"
              />
            </div>
            {(() => {
              const tpl = templates.find((t) => t.id === bulkTemplateId);
              const seg = MOCK_SEGMENTS.find((s) => s.key === bulkSegment);
              if (!tpl || !seg) return null;
              return (
                <p className="rounded-md bg-accent px-3 py-2 text-xs text-foreground-soft">
                  预计发放 <strong>{seg.count.toLocaleString()}</strong> 张 ·{' '}
                  <strong>{tpl.name_zh}</strong> · {tpl.validity_days} 天有效
                </p>
              );
            })()}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setBulkOpen(false)}>
              取消
            </Button>
            <Button onClick={handleBulkIssue}>确认发放</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Audit panel ── */}
      <AuditPanel refreshKey={auditKey} />
    </div>
  );
}

function kindLabel(k: CouponTemplateKind): string {
  return { discount: '折扣券', voucher: '代金券', fixed: '固定价券' }[k];
}
