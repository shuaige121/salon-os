'use client';

/**
 * P5-B2 · Manager/finance/boss inbox client component.
 *
 * Renders three tabs:
 *   pending  (default) — live view of what needs my decision, polls every 5s
 *   approved           — audit trail of what I approved
 *   rejected           — audit trail of what I rejected
 *
 * Filter-by-status maps directly to the server's `?status=` query param;
 * the role-scoping filter (manager-tier vs. finance-tier vs. boss-tier) is
 * always applied server-side from the caller's JWT — no client-side toggle.
 */

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { AlertTriangle, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { ApprovalRow } from '@/components/approvals/approval-row';
import {
  useApprovals,
  type ApprovalStatus
} from '@/hooks/use-approvals';

type Tab = 'pending' | 'approved' | 'rejected';

export function ApprovalsInboxClient({
  locale
}: {
  locale: 'zh-CN' | 'en';
}) {
  const t = useTranslations('approvals');
  const [tab, setTab] = useState<Tab>('pending');

  // Poll only on the pending tab — decided rows don't change.
  const query = useApprovals({
    status: tab as ApprovalStatus,
    mine: false,
    poll: tab === 'pending',
    limit: 100
  });

  // Pending badge on the pending tab — pre-fetch the pending count for
  // the other tabs too so we can surface the badge even while viewing
  // a different tab.  TanStack cache keys partition so this is a separate
  // query (cheap — ~20 rows max).
  const pendingSidebar = useApprovals({
    status: 'pending',
    poll: true,
    limit: 100
  });
  const pendingCount = pendingSidebar.data?.total ?? 0;

  return (
    <div className="flex flex-col gap-5">
      {/* Tab bar */}
      <div className="flex gap-1 rounded-md border border-border bg-surface p-1">
        <TabButton
          active={tab === 'pending'}
          onClick={() => setTab('pending')}
          label={t('tab.pending')}
          badge={pendingCount > 0 ? pendingCount : undefined}
        />
        <TabButton
          active={tab === 'approved'}
          onClick={() => setTab('approved')}
          label={t('tab.approved')}
        />
        <TabButton
          active={tab === 'rejected'}
          onClick={() => setTab('rejected')}
          label={t('tab.rejected')}
        />
      </div>

      {/* Error */}
      {query.isError && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="flex items-center gap-3 p-4 text-sm">
            <AlertTriangle
              className="size-4 shrink-0 text-destructive"
              aria-hidden
            />
            <div className="flex-1">
              <p className="font-medium text-destructive">
                {t('errorTitle')}
              </p>
              <p className="text-muted-foreground">
                {query.error?.message || t('errorGeneric')}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => query.refetch()}
              disabled={query.isFetching}
            >
              {t('retry')}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Loading */}
      {query.isPending && !query.isError && (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
          <Clock className="size-4 animate-spin" />
          {t('loading')}
        </div>
      )}

      {/* Empty */}
      {!query.isPending &&
        !query.isError &&
        (query.data?.items.length ?? 0) === 0 && (
          <p className="py-12 text-center text-sm text-muted-foreground">
            {t(`empty.${tab}` as Parameters<typeof t>[0])}
          </p>
        )}

      {/* List */}
      {!query.isPending &&
        !query.isError &&
        (query.data?.items.length ?? 0) > 0 && (
          <ul className="flex flex-col gap-3">
            {query.data!.items.map((a) => (
              <ApprovalRow
                key={a.id}
                approval={a}
                locale={locale}
                t={t}
              />
            ))}
          </ul>
        )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  label,
  badge
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  badge?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'relative flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150',
        'min-h-[36px]',
        active
          ? 'bg-primary text-primary-fg'
          : 'text-foreground-soft hover:bg-accent'
      )}
    >
      {label}
      {badge !== undefined && (
        <Badge
          variant={active ? 'outline' : 'danger'}
          className="size-5 p-0 text-xs"
        >
          {badge}
        </Badge>
      )}
    </button>
  );
}
