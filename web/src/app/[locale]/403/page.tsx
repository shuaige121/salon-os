/**
 * Salon OS · `/[locale]/403` — permission-denied landing page (Wave X3).
 *
 * Reached when `web/src/middleware.ts` denies a route-level RBAC check — for
 * example a staff user typing `/zh-CN/wa/history` into the URL bar. Pre
 * Wave X3 those requests rendered the full page shell and leaked PII
 * (phone numbers, conversation bodies) from fixtures because there was no
 * server-side guard. The middleware now redirects to this page with
 * `?reason=<permission-key>&from=<original-path>` and this page renders a
 * friendly deny screen styled identically to the <PermissionGuard> deny UI
 * so the user experience is consistent across the app.
 *
 * The page is listed in `PUBLIC_SEGMENTS` inside the middleware so reaching
 * it never triggers the JWT auth check — otherwise an unauthenticated user
 * would bounce to /login when the middleware itself redirected them here.
 *
 * Server Component so next-intl can resolve zh-CN / en locale server-side
 * for the button label.
 */
import { ShieldOff } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { PERMISSIONS, type PermissionKey } from '@/lib/permissions';

type SearchParams = Promise<{ reason?: string; from?: string }>;

/**
 * Look up the permission label for a best-effort human-readable message.
 * Falls back to the raw key when the `reason` query param doesn't match
 * any known permission (e.g. malformed middleware redirect, stale deploy).
 */
function resolveLabel(reason: string | undefined): {
  label: string;
  key: string;
} {
  if (!reason) {
    return { label: '访问此页面', key: '' };
  }
  const entry = (PERMISSIONS as Record<string, { label: string }>)[reason as PermissionKey];
  if (entry) {
    return { label: entry.label, key: reason };
  }
  return { label: reason, key: reason };
}

export default async function ForbiddenPage({
  searchParams
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const { label, key } = resolveLabel(params.reason);
  const from = params.from;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-background px-4 text-center">
      <div className="rounded-full bg-accent p-4">
        <ShieldOff className="size-8 text-muted-foreground" aria-hidden />
      </div>
      <div className="space-y-1">
        <h1 className="font-display text-2xl italic text-foreground">权限不足</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          此页面需要 <span className="font-medium text-foreground">{label}</span>
          {key ? (
            <>
              {' '}
              权限（<span className="font-mono text-xs">{key}</span>）
            </>
          ) : (
            ''
          )}
          。请联系老板或财务。
        </p>
        {from ? (
          <p className="text-xs text-muted-foreground/80">
            来源路径：<span className="font-mono">{from}</span>
          </p>
        ) : null}
      </div>
      <Button asChild variant="outline" size="sm">
        <Link href="/dashboard">返回首页</Link>
      </Button>
    </div>
  );
}
