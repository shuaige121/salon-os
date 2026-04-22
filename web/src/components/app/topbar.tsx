'use client';

import { ChevronDown, LogOut, Moon, Sun, User } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { MobileNav } from '@/components/app/mobile-nav';
import { Link, useRouter, usePathname } from '@/i18n/navigation';
import { clearSession } from '@/lib/auth/mock';
import { routing } from '@/i18n/routing';

/**
 * Top bar: mobile menu trigger · tenant pill · theme toggle · user menu.
 * Displays tenant as "new gen101-企业" per MRRJ-REFERENCE.md §1 top-bar spec.
 */
export function TopBar() {
  const t = useTranslations('topbar');
  const tCommon = useTranslations('common');
  const tSidebar = useTranslations('sidebar');
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const locale = useLocale();

  const onLogout = () => {
    clearSession();
    router.replace('/login');
  };

  const onSwitchLocale = (next: (typeof routing.locales)[number]) => {
    router.replace(pathname, { locale: next });
  };

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/70 lg:px-6">
      <MobileNav />
      <div className="hidden items-center gap-2 sm:flex">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="rounded-xl">
              <span className="tabular-nums">{t('tenant')}</span>
              <ChevronDown className="size-3.5 opacity-70" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64">
            <DropdownMenuLabel>{t('switch')}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem>Dan Hana · Enterprise</DropdownMenuItem>
            <DropdownMenuItem>Callista · Enterprise</DropdownMenuItem>
            <DropdownMenuItem>new gen · Enterprise</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('theme')}
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        >
          <Sun className="size-4 dark:hidden" aria-hidden />
          <Moon className="hidden size-4 dark:block" aria-hidden />
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="gap-2">
              <span className="inline-flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-semibold">
                J
              </span>
              <span className="hidden sm:inline text-sm">Joe</span>
              <ChevronDown className="size-3.5 opacity-70" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>Joe Chow · boss</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/settings" className="flex items-center gap-2">
                <User className="size-4" /> Settings
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-[10px]">
              {tSidebar('langSwitch')}
            </DropdownMenuLabel>
            {routing.locales.map((l) => (
              <DropdownMenuItem
                key={l}
                disabled={l === locale}
                onSelect={() => onSwitchLocale(l)}
              >
                {l === 'zh-CN' ? '中文（简体）' : 'English'}
                {l === locale && <span className="ml-auto text-xs">✓</span>}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onLogout} className="text-destructive">
              <LogOut className="mr-2 size-4" /> {tCommon('logout')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
