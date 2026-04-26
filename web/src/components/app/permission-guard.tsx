/**
 * Salon OS · Polish-5 — `<PermissionGuard>` server-side page-level RBAC.
 *
 * Prior to this contract the `/admin/coupons` page was the only one that
 * showed a full-page "权限不足" deny screen when a user without the required
 * permission hit the route. Every other guarded page rendered the full UI
 * shell and then showed a "ROLE_FORBIDDEN" error card inside, because the
 * backend 403 only surfaced after the client-side fetch.
 *
 * This component centralises that guard. It reads the middleware-injected
 * role via `getServerRole()` and short-circuits to the same deny UI pattern
 * (mirrored from `<AccessDenied>` so the visual is identical) when the role
 * does not hold the requested permission. Permission keys come from the
 * canonical `PERMISSIONS` map in `@/lib/permissions` — identical to what
 * the API enforces.
 *
 * Usage (server component):
 *
 *   import { PermissionGuard } from '@/components/app/permission-guard';
 *
 *   export default async function ReportsPage() {
 *     return (
 *       <PermissionGuard required="reports.read">
 *         <ReportsClient />
 *       </PermissionGuard>
 *     );
 *   }
 *
 * Or with multiple keys where ANY suffices:
 *
 *   <PermissionGuard requiredAny={['coupon.create','gift.create']}>...</PermissionGuard>
 */

import type { ReactNode } from 'react';
import { ShieldOff } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { getServerRole } from '@/lib/auth/server-session';
import { can, requireAnyOf, PERMISSIONS, type PermissionKey } from '@/lib/permissions';

export type PermissionGuardProps =
  | {
      required: PermissionKey;
      requiredAny?: never;
      children: ReactNode;
    }
  | {
      required?: never;
      requiredAny: PermissionKey[];
      children: ReactNode;
    };

export async function PermissionGuard(props: PermissionGuardProps) {
  const role = await getServerRole();

  const allowed = props.required
    ? can(role, props.required)
    : requireAnyOf(props.requiredAny, role);

  if (allowed) {
    return <>{props.children}</>;
  }

  const permissionLabel = props.required
    ? PERMISSIONS[props.required].label
    : props.requiredAny
        .map((k) => PERMISSIONS[k].label)
        .join(' / ');

  const permissionKeyDisplay = props.required
    ? props.required
    : props.requiredAny.join(' / ');

  return (
    <DenyScreen permissionLabel={permissionLabel} permissionKey={permissionKeyDisplay} />
  );
}

/**
 * The deny UI — kept identical in spirit to `<AccessDenied>` used by
 * `/admin/coupons` so the user experience is consistent across every
 * guarded page. Mobile-first layout · zh-CN copy.
 */
function DenyScreen({
  permissionLabel,
  permissionKey
}: {
  permissionLabel: string;
  permissionKey: string;
}) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-5 px-4 text-center">
      <div className="rounded-full bg-accent p-4">
        <ShieldOff className="size-8 text-muted-foreground" aria-hidden />
      </div>
      <div className="space-y-1">
        <h2 className="font-display text-xl italic text-foreground">权限不足</h2>
        <p className="max-w-sm text-sm text-muted-foreground">
          此页面需要 <span className="font-medium text-foreground">{permissionLabel}</span> 权限
          （<span className="font-mono text-xs">{permissionKey}</span>）。请联系老板或财务。
        </p>
      </div>
      <Button asChild variant="outline" size="sm">
        <Link href="/dashboard">返回首页</Link>
      </Button>
    </div>
  );
}
