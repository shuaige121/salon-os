'use client';

import { ArrowLeft, ChevronDown, LogOut, Moon, Sun, User } from 'lucide-react';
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
import { SkinSwitcher } from '@/components/app/skin-switcher';
import { StorePicker } from '@/components/app/store-picker';
import { Link, useRouter, usePathname } from '@/i18n/navigation';
import { apiLogout } from '@/lib/auth/api';
import { SESSION_QUERY_KEY, useSession } from '@/hooks/use-session';
import { useTenantSummary } from '@/hooks/use-tenant-summary';
import { useQueryClient } from '@tanstack/react-query';
import { routing } from '@/i18n/routing';
import type { Role } from '@salon-os/shared';

/**
 * P5-A2 · Derive the single-character initial shown inside the avatar pill
 * from the authenticated user's name. Chinese display names use the first
 * glyph (Array.from over the string to respect grapheme boundaries); ASCII
 * names use the first letter, uppercased. Empty string collapses to '?' so
 * the pill never renders blank.
 *
 * Previously hardcoded as "J" for "Joe".
 */
function deriveAvatarInitial(name: string | null | undefined): string {
  if (!name) return '?';
  const trimmed = name.trim();
  if (!trimmed) return '?';
  const first = Array.from(trimmed)[0] ?? '?';
  // toUpperCase is a no-op on Chinese characters and matches the original
  // styling ("J" was already uppercase).
  return first.toUpperCase();
}

/**
 * Top bar: mobile menu trigger · tenant pill · theme toggle · user menu.
 *
 * P5-A2 · Avatar initial + dropdown label + dropdown menu heading all come
 * from the real `useSession()` result. Roles render via
 * `topbar.roles.{role}` translations so we show "老板" / "Boss" depending
 * on locale instead of the raw English role id.
 *
 * Polish-6b (2026-04-24) · The tenant pill used to read from the static
 * `topbar.tenant` i18n key ("new gen101-企业"), which stuck around on every
 * tenant's instance regardless of which enterprise the user was actually
 * logged into — two out of three persona walkthroughs flagged it as
 * confusing. We now source the label from the live `/api/tenant/summary`
 * query via `useTenantSummary()` (already cached for the sidebar footer) so
 * the pill shows the authed user's real tenant name. Static fallback only
 * kicks in during the hydration window before the first summary response.
 *
 * Polish-6c (2026-04-24) · Removed the tenant/enterprise switcher dropdown
 * (previously listed "Dan Hana / Callista / new gen"). Business rule: one
 * account is scoped to a single enterprise and cannot switch. Replaced with
 * a non-interactive badge displaying "<tenantName> · <storeCount> 家门店" so
 * users still see their context without a click affordance that implied
 * cross-enterprise switching. No per-store switcher: Manager/Staff are
 * RBAC-scoped to their own store; Boss/Finance drill via report storeId
 * filters, not a global selector.
 */
export function TopBar() {
  const t = useTranslations('topbar');
  const tCommon = useTranslations('common');
  const tSidebar = useTranslations('sidebar');
  const tRoles = useTranslations('topbar.roles');
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const { session } = useSession();
  const tenantSummary = useTenantSummary();

  // Polish-6b — prefer the live tenant name, fall back to the sidebar's
  // `tenantName` string while the summary query is in flight (same default
  // the sidebar footer uses, so the two surfaces stay in sync during hydration).
  const tenantLabel =
    tenantSummary.data?.tenantName ?? tSidebar('tenantName');

  // P5-A2 — derived display strings. Fall back to an empty pill + role-only
  // label while session hydrates rather than rendering "Joe" / "Joe Chow".
  const displayName = session?.name ?? '';
  const initial = deriveAvatarInitial(displayName);
  const roleLabel = session?.role
    ? tRoles(session.role as Role)
    : '';
  const fullLabel = session
    ? displayName
      ? `${displayName} · ${roleLabel}`
      : roleLabel
    : '';

  /**
   * C8-A3 logout flow:
   *   1. POST /auth/logout — server emits Set-Cookie with Max-Age=0, clearing
   *      the HttpOnly `salon_os_session` cookie. We await so the cleared
   *      cookie is committed BEFORE we navigate.
   *   2. Invalidate the ['auth','me'] query so every `useSession()` consumer
   *      sees `session = null` on its next render.
   *   3. Redirect to /login. Middleware would redirect on the next authed
   *      request anyway, but this avoids a flash of the current page.
   */
  const onLogout = async () => {
    await apiLogout();
    await queryClient.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
    router.replace('/login');
  };

  const onSwitchLocale = (next: (typeof routing.locales)[number]) => {
    router.replace(pathname, { locale: next });
  };

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/70 lg:px-6">
      <MobileNav />
      {/* 全局返回键 — 除首页(dashboard)外，每页都提供浏览器历史后退，
          确保任意下钻页面都能一键返回。 */}
      {pathname !== '/dashboard' && (
        <Button
          variant="ghost"
          size="sm"
          className="gap-1.5"
          onClick={() => router.back()}
          aria-label={locale.startsWith('zh') ? '返回' : 'Back'}
        >
          <ArrowLeft className="size-4" aria-hidden />
          <span className="hidden text-sm sm:inline">
            {locale.startsWith('zh') ? '返回' : 'Back'}
          </span>
        </Button>
      )}
      {/*
        Polish-6c · Display-only tenant badge. Previously a dropdown that
        listed hardcoded "Dan Hana / Callista / new gen" entries implying
        cross-enterprise switching, which contradicts the business rule
        (1 account = 1 enterprise). Now a plain non-interactive pill so the
        user sees their tenant context without a misleading affordance.
        Store count appended when the live summary resolves.
      */}
      <div
        className="hidden items-center gap-2 sm:flex"
        data-testid="topbar-tenant-label"
      >
        <div
          className="inline-flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-3 py-1.5 text-sm"
          aria-label={tenantLabel}
        >
          <span className="font-medium tabular-nums">{tenantLabel}</span>
          {tenantSummary.data?.storeCount != null && (
            <span className="text-muted-foreground text-xs tabular-nums">
              · {tenantSummary.data.storeCount}{' '}
              {locale.startsWith('zh') ? '家门店' : 'stores'}
            </span>
          )}
        </div>
      </div>

      <div className="ml-auto flex items-center gap-2">
        {/* Wave X2 · store picker — visible only for boss/finance.
            `<StorePicker />` self-gates on role via context; it returns null
            for manager/staff. Sits between the tenant-label badge (which is
            non-interactive) and the skin switcher so the reading order
            matches the mental hierarchy: which tenant → which store → which
            skin → personal controls. */}
        <StorePicker />
        {/* Wave A · skin switcher — swaps visual skin via <html data-skin>.
            Sits beside the light/dark toggle; both operate on independent
            axes (light↔dark comes from next-themes, skin from SkinProvider). */}
        <SkinSwitcher />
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
                {initial}
              </span>
              <span className="hidden sm:inline text-sm">{displayName}</span>
              <ChevronDown className="size-3.5 opacity-70" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>{fullLabel}</DropdownMenuLabel>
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
