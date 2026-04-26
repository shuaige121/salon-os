/**
 * Salon OS · `<StaffHome>` — role-aware dashboard view for staff (Wave X3).
 *
 * Walker evidence (yuangong persona): staff lands on `/dashboard` which
 * calls `useStats` → `/api/stats` → 403 ROLE_FORBIDDEN → renders a red
 * "无法加载数据" error card. Hostile UX — staff didn't do anything wrong,
 * they just aren't entitled to tenant-wide stats.
 *
 * Root cause: `stats:read` permission allowlist is `[boss, finance,
 * manager]` (see api/src/lib/permissions.ts). Fixing server-side to admit
 * staff with an own-store filter feels wrong — staff have no business
 * seeing aggregate store revenue, even their own. Better solution:
 * branch the dashboard page by role and never fire `useStats` for staff.
 *
 * This component is the staff branch. It shows:
 *   · welcome header with the user's display name (middleware-forwarded).
 *   · shortcut to the cashier POS (staff's primary workflow).
 *   · shortcut to the staff's own profile detail (schedule / commission
 *     eventually — the detail page already supports own-profile view).
 *   · shortcut to mobile clock (WeCom QR attendance, if deployed).
 *
 * Zero API calls. Zero 403s. Just plain links.
 *
 * Server Component — so it can resolve next-intl `getTranslations` directly
 * and we don't ship React-Query for a page that fires no queries.
 */
import { getTranslations } from 'next-intl/server';
import { Clock, ShoppingCart, User } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card';
import type { ServerSessionView } from '@/lib/auth/server-session';

export interface StaffHomeProps {
  session: ServerSessionView;
  locale: string;
}

interface ShortcutProps {
  href: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  title: string;
  description: string;
}

function Shortcut({ href, icon: Icon, title, description }: ShortcutProps) {
  return (
    <Link
      href={href}
      className="group block focus:outline-none"
    >
      <Card className="transition-all hover:border-primary/50 hover:shadow-md group-focus-visible:ring-2 group-focus-visible:ring-primary">
        <CardContent className="flex items-start gap-4 p-6">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
            <Icon className="size-5" aria-hidden />
          </div>
          <div className="flex-1 space-y-1">
            <CardTitle className="text-base">{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

export async function StaffHome({ session, locale }: StaffHomeProps) {
  const t = await getTranslations({ locale, namespace: 'dashboard' });

  // Fall back to generic greeting (never fabricate a default like "Joe" —
  // see P5-A2 rationale in dashboard/page.tsx).
  const greeting = session.name
    ? t('greetingNamed', { name: session.name })
    : t('greeting');

  const dateFmt = new Intl.DateTimeFormat(locale === 'zh-CN' ? 'zh-SG' : 'en-SG', {
    dateStyle: 'full',
    timeZone: 'Asia/Singapore'
  });
  const today = dateFmt.format(new Date());

  // Staff can only open their own profile detail. If the JWT `userId` isn't
  // present (shouldn't happen in prod — middleware injected it), fall back
  // to the staff list which will 403 cleanly via the employees.read guard.
  const ownProfileHref = session.userId
    ? `/staff/${session.userId}`
    : '/staff';

  return (
    <div className="flex flex-col gap-8 px-4 py-8 lg:px-8">
      <header className="space-y-2">
        <h1 className="font-display text-4xl italic text-foreground lg:text-5xl">
          {greeting}
        </h1>
        <p className="text-foreground-soft">
          {t('subtitle', { date: today })}
        </p>
      </header>

      <section
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        aria-label="Staff shortcuts"
      >
        <Shortcut
          href="/cashier"
          icon={ShoppingCart}
          title="收银开单"
          description="进入 POS 为顾客开单 / 收款"
        />
        <Shortcut
          href={ownProfileHref}
          icon={User}
          title="我的信息"
          description="查看个人档案 / 排班 / 提成"
        />
        <Shortcut
          href="/m/clock"
          icon={Clock}
          title="打卡 / 考勤"
          description="上下班 QR 打卡（移动端）"
        />
      </section>
    </div>
  );
}
