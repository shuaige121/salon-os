'use client';

import * as React from 'react';
import { Menu } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { NAV_ITEMS, Sparkles, filterNavItemsByRole } from './nav-items';
import { useSession } from '@/hooks/use-session';
import { useTenantSummary } from '@/hooks/use-tenant-summary';

/**
 * Mobile drawer. Must mirror the Sidebar's role-aware filter (P5-A3) so
 * staff reading the drawer on a phone see the same 4 items that the desktop
 * sidebar would render on a tablet/laptop. `filterNavItemsByRole` is the
 * single source of truth shared by both surfaces.
 *
 * P5-A2 · SheetDescription ("Dan Hana Group") is now sourced from the live
 * tenant summary so a tenant rename would propagate without edits here.
 */
export function MobileNav() {
  const t = useTranslations('nav');
  const tSidebar = useTranslations('sidebar');
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const { session } = useSession();
  const tenantSummary = useTenantSummary();

  // Close drawer when the user completes a nav click.
  React.useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const visibleItems = React.useMemo(
    () => filterNavItemsByRole(NAV_ITEMS, session?.role ?? null),
    [session?.role]
  );

  const tenantLabel = tenantSummary.data?.tenantName ?? tSidebar('tenantName');

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation">
          <Menu className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-[85vw] max-w-sm px-0">
        <SheetHeader className="px-6">
          <SheetTitle className="flex items-center gap-2 font-display text-2xl">
            <Sparkles className="size-5 text-primary" aria-hidden />
            Salon OS
          </SheetTitle>
          <SheetDescription>{tenantLabel}</SheetDescription>
        </SheetHeader>
        <nav className="mt-6 px-3">
          <ul className="flex flex-col gap-0.5">
            {visibleItems.map((item) => {
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-3 rounded-md px-3 py-3 text-base transition-colors',
                      active
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-foreground-soft hover:bg-accent hover:text-foreground'
                    )}
                  >
                    <Icon className="size-5 shrink-0" aria-hidden />
                    <span>{t(item.key as Parameters<typeof t>[0])}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
