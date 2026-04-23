'use client';

import { ClipboardList } from 'lucide-react';
import { recentAudit } from '@/lib/fixtures/admin/audit/log';

/**
 * Audit log panel — shows the 5 most-recent admin actions.
 * Rendered at the bottom of every C13 admin page.
 *
 * Uses `recentAudit()` from the module-level mutable log so new actions
 * appended in the same session appear immediately after a re-render.
 */
export function AuditPanel({ refreshKey }: { refreshKey?: number }) {
  // refreshKey is a prop bump from the parent to trigger re-render after writes
  void refreshKey;
  const entries = recentAudit(5);

  return (
    <section
      aria-label="最近审计"
      className="mt-8 rounded-md border border-border bg-surface/50 px-4 py-4"
    >
      <div className="mb-3 flex items-center gap-2">
        <ClipboardList className="size-4 text-muted-foreground" aria-hidden />
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          最近操作日志（最新 5 条）
        </h3>
      </div>
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">暂无记录</p>
      ) : (
        <ol className="space-y-2">
          {entries.map((e) => (
            <li key={e.id} className="flex flex-col gap-0.5 text-xs">
              <span className="font-mono text-muted-foreground">
                {new Date(e.ts).toLocaleString('zh-SG', { timeZone: 'Asia/Singapore' })}
                {' · '}
                <span className="text-foreground-soft">{e.actorRole}</span>
              </span>
              <span className="text-foreground">{e.description}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
