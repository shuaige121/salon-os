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
import { NAV_ITEMS, Sparkles } from './nav-items';

export function MobileNav() {
  const t = useTranslations('nav');
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);

  // Close drawer when the user completes a nav click.
  React.useEffect(() => {
    setOpen(false);
  }, [pathname]);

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
          <SheetDescription>Dan Hana Group</SheetDescription>
        </SheetHeader>
        <nav className="mt-6 px-3">
          <ul className="flex flex-col gap-0.5">
            {NAV_ITEMS.map((item) => {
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
