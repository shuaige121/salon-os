'use client';

/**
 * C13 · /admin/gifts — Gift instance list + filter + revoke + bulk issue.
 *
 * RBAC guard: requireAnyOf(['coupon.create','gift.create'])
 *
 * C8-C (2026-04-24): migrated `requireAnyOf` from the mock fixture to the
 * canonical `@/lib/permissions` module. Permission keys resolve against the
 * shared PERMISSIONS map — same semantics, single source of truth.
 *
 * P5-B3 (2026-04-24): template-level data now persisted to D1 via /api/gifts.
 * The `useGifts` hook replaces the `MOCK_GIFT_TEMPLATES` import for the bulk-
 * issue template picker. Instance-level state (revoke, bulk issue) stays on
 * MOCK_GIFT_INSTANCES until the future `mkt_gift_instances` contract lands.
 *
 * Mobile-first · zh-CN · no new dependencies.
 */

import { useCallback, useMemo, useState } from 'react';
import { Gift, Plus, Search, Slash } from 'lucide-react';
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
  MOCK_GIFT_INSTANCES,
  generateGiftCode,
  type GiftInstance,
  type GiftStatus
} from '@/lib/fixtures/admin/gifts';
import {
  MOCK_SEGMENTS,
  type SegmentKey
} from '@/lib/fixtures/admin/coupons';
import { useGifts } from '@/hooks/use-gifts';
import { formatCents } from '@/lib/money';
import type { Role } from '@salon-os/shared';

// ─── Types ───────────────────────────────────────────────────────────────────

type FilterStatus = GiftStatus | 'all';

interface BulkIssueDraft {
  templateId: string;
  segmentKey: SegmentKey;
  note: string;
}

// ─── Component ───────────────────────────────────────────────────────────────

export function GiftsAdminClient({
  role,
  locale
}: {
  role: Role;
  locale: 'zh-CN' | 'en';
}) {
  // RBAC guard — mock · C6 agent provides authority lib/permissions.ts
  if (!requireAnyOf(['coupon.create', 'gift.create'], role)) {
    return <AccessDenied />;
  }

  return <GiftsAdminContent role={role} locale={locale} />;
}

function GiftsAdminContent({
  role,
  locale
}: {
  role: Role;
  locale: 'zh-CN' | 'en';
}) {
  void role;

  // P5-B3 · templates come from D1 via /api/gifts. Instances still on mock.
  const giftsQuery = useGifts({ status: 'active' });
  const templates = useMemo(
    () => giftsQuery.data?.items ?? [],
    [giftsQuery.data]
  );

  const [instances, setInstances] = useState<GiftInstance[]>(() => [...MOCK_GIFT_INSTANCES]);
  const [filterStatus, setFilterStatus] = useState<FilterStatus>('all');
  const [search, setSearch] = useState('');
  const [revokeTarget, setRevokeTarget] = useState<GiftInstance | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkDraft, setBulkDraft] = useState<BulkIssueDraft>({
    templateId: '',
    segmentKey: 'all_active',
    note: ''
  });
  const [auditKey, setAuditKey] = useState(0);

  const bumpAudit = useCallback(() => setAuditKey((k) => k + 1), []);

  const filtered = useMemo(() => {
    let list = instances;
    if (filterStatus !== 'all') {
      list = list.filter((g) => g.status === filterStatus);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (g) =>
          g.giftCode.toLowerCase().includes(q) ||
          g.issuedTo.toLowerCase().includes(q) ||
          g.templateName.toLowerCase().includes(q)
      );
    }
    return list;
  }, [instances, filterStatus, search]);

  const handleRevoke = () => {
    if (!revokeTarget) return;
    setInstances((prev) =>
      prev.map((g) =>
        g.id === revokeTarget.id
          ? { ...g, status: 'revoked', revokedAt: new Date().toISOString() }
          : g
      )
    );
    appendAudit('gift.revoke', `作废礼品码 ${revokeTarget.giftCode}（${revokeTarget.issuedTo}）`);
    toast.success(`已作废 ${revokeTarget.giftCode}`);
    setRevokeTarget(null);
    bumpAudit();
  };

  const handleBulkIssue = () => {
    const tpl = templates.find((t) => t.id === bulkDraft.templateId);
    const seg = MOCK_SEGMENTS.find((s) => s.key === bulkDraft.segmentKey);
    if (!tpl || !seg) return;

    const now = new Date().toISOString();
    const expiry = new Date(Date.now() + tpl.validity_days * 86_400_000).toISOString();

    // NOTE P5-B3: bulk-issue instances remain mock — the future
    // `mkt_gift_instances` table + server-side issue endpoint will replace
    // this hand-generated preview.
    const newInstances: GiftInstance[] = Array.from({ length: Math.min(seg.count, 3) }).map(
      (_, i) => ({
        id: `gft_inst_bulk_${Date.now()}_${i}`,
        templateId: tpl.id,
        templateName: tpl.name_zh,
        giftCode: generateGiftCode(),
        faceValueCents: Number(tpl.face_value_cents),
        status: 'active' as const,
        issuedTo: `会员批量 ${i + 1} [mock]`,
        issuedAt: now,
        expiresAt: expiry,
        entityName: tpl.entity_id ?? '—',
        storeIssuedAt: '系统批量',
        note: bulkDraft.note || `批量发放 · 分群：${seg.labelZh}`
      })
    );

    setInstances((prev) => [...newInstances, ...prev]);
    appendAudit(
      'gift.bulk_issue',
      `批量发放 ${seg.count} 张「${tpl.name_zh}」→ 分群「${seg.labelZh}」`
    );
    toast.success(`已批量发放 ${seg.count} 张（mock 预览 3 张）`);
    setBulkOpen(false);
    bumpAudit();
  };

  const statusVariant = (s: GiftStatus): 'success' | 'default' | 'danger' => {
    if (s === 'active') return 'success';
    if (s === 'revoked') return 'danger';
    return 'default';
  };

  const statusLabel = (s: GiftStatus) => {
    return { active: '有效', redeemed: '已兑换', revoked: '已作废' }[s];
  };

  return (
    <div className="flex flex-col gap-5 px-4 py-6 lg:px-6">
      {/* ── Header ── */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-3xl italic text-foreground lg:text-4xl">礼品管理</h1>
          <p className="text-sm text-muted-foreground">发放 · 查询 · 作废 · GFT-XXXXXX 格式</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/gifts/new">
              <Plus className="mr-1 size-4" />
              新建礼品
            </Link>
          </Button>
          <Button size="sm" onClick={() => setBulkOpen(true)}>
            <Gift className="mr-1 size-4" />
            批量发放
          </Button>
        </div>
      </header>

      {/* ── Filters ── */}
      <div className="flex flex-col gap-3 rounded-md border border-border bg-surface/50 px-3 py-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索礼品码 / 会员 / 模板名"
            className="pl-9"
            autoComplete="off"
          />
        </div>
        <div className="flex items-center gap-3">
          <Select
            value={filterStatus}
            onValueChange={(v) => setFilterStatus(v as FilterStatus)}
          >
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部状态</SelectItem>
              <SelectItem value="active">有效</SelectItem>
              <SelectItem value="redeemed">已兑换</SelectItem>
              <SelectItem value="revoked">已作废</SelectItem>
            </SelectContent>
          </Select>
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            共 {filtered.length} 条
          </span>
        </div>
      </div>

      {/* ── Desktop table ── */}
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>礼品码</TableHead>
              <TableHead>模板</TableHead>
              <TableHead className="text-right">面值</TableHead>
              <TableHead>发放对象</TableHead>
              <TableHead>到期</TableHead>
              <TableHead>状态</TableHead>
              <TableHead className="w-0 text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((g) => (
              <TableRow key={g.id}>
                <TableCell className="font-mono text-sm">{g.giftCode}</TableCell>
                <TableCell className="max-w-[160px] truncate">{g.templateName}</TableCell>
                <TableCell className="text-right font-mono tabular-nums">
                  {formatCents(g.faceValueCents, locale)}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">{g.issuedTo}</TableCell>
                <TableCell className="text-sm tabular-nums">
                  {g.expiresAt.slice(0, 10)}
                </TableCell>
                <TableCell>
                  <Badge variant={statusVariant(g.status)}>{statusLabel(g.status)}</Badge>
                </TableCell>
                <TableCell className="text-right">
                  {g.status === 'active' && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-8 text-muted-foreground hover:text-danger"
                      onClick={() => setRevokeTarget(g)}
                      title="作废"
                    >
                      <Slash className="size-4" />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                  暂无匹配礼品
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* ── Mobile cards ── */}
      <ul className="flex flex-col gap-3 md:hidden">
        {filtered.map((g) => (
          <li
            key={g.id}
            className="flex flex-col gap-2 rounded-md border border-border bg-card p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-sm font-semibold">{g.giftCode}</span>
              <Badge variant={statusVariant(g.status)}>{statusLabel(g.status)}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">{g.templateName}</p>
            <dl className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <dt className="uppercase tracking-wide text-muted-foreground">面值</dt>
                <dd className="font-mono tabular-nums">
                  {formatCents(g.faceValueCents, locale)}
                </dd>
              </div>
              <div>
                <dt className="uppercase tracking-wide text-muted-foreground">发放对象</dt>
                <dd>{g.issuedTo}</dd>
              </div>
              <div className="col-span-2">
                <dt className="uppercase tracking-wide text-muted-foreground">到期日</dt>
                <dd className="tabular-nums">{g.expiresAt.slice(0, 10)}</dd>
              </div>
            </dl>
            {g.status === 'active' && (
              <div className="flex justify-end">
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-muted-foreground hover:text-danger"
                  onClick={() => setRevokeTarget(g)}
                >
                  <Slash className="mr-1 size-3" /> 作废
                </Button>
              </div>
            )}
          </li>
        ))}
        {filtered.length === 0 && (
          <li className="rounded-md border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
            暂无匹配礼品
          </li>
        )}
      </ul>

      {/* ── Revoke confirm dialog ── */}
      <Dialog open={revokeTarget !== null} onOpenChange={(o) => !o && setRevokeTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>确认作废？</DialogTitle>
            <DialogDescription>
              即将作废礼品码{' '}
              <span className="font-mono font-semibold">{revokeTarget?.giftCode}</span>。作废后无法恢复。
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
            <DialogTitle>批量发放礼品</DialogTitle>
            <DialogDescription>
              选择礼品模板和目标分群，系统将为分群内所有会员生成礼品码。
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="space-y-2">
              <Label>礼品模板</Label>
              <Select
                value={bulkDraft.templateId}
                onValueChange={(v) => setBulkDraft((d) => ({ ...d, templateId: v }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {templates.filter((t) => t.active === 1).map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name_zh} · {formatCents(Number(t.face_value_cents), locale)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>目标分群</Label>
              <Select
                value={bulkDraft.segmentKey}
                onValueChange={(v) => setBulkDraft((d) => ({ ...d, segmentKey: v as SegmentKey }))}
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
                value={bulkDraft.note}
                onChange={(e) => setBulkDraft((d) => ({ ...d, note: e.target.value }))}
                placeholder="例：周年庆活动礼品"
              />
            </div>
            {/* Preview */}
            {(() => {
              const tpl = templates.find((t) => t.id === bulkDraft.templateId);
              const seg = MOCK_SEGMENTS.find((s) => s.key === bulkDraft.segmentKey);
              if (!tpl || !seg) return null;
              return (
                <p className="rounded-md bg-accent px-3 py-2 text-xs text-foreground-soft">
                  预计发放 <strong>{seg.count.toLocaleString()}</strong> 张 ·{' '}
                  <strong>{tpl.name_zh}</strong> · 面值{' '}
                  <strong>{formatCents(Number(tpl.face_value_cents), locale)}</strong> · 有效期{' '}
                  <strong>{tpl.validity_days}</strong> 天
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
