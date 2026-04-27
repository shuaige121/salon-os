'use client';

/**
 * Salon OS · Skin switcher (Wave A).
 *
 * Small dropdown mounted in the top bar. Shows the current skin's 3-colour
 * swatch as the trigger; clicking opens a menu listing every registered
 * skin with its preview + bilingual display name.
 *
 * UX notes:
 *   - Switching is INSTANT — `setSkin` mutates `<html data-skin>` and the
 *     CSS vars repaint the whole tree in one frame. No loading state, no
 *     route reload.
 *   - We don't use icons — the 3-colour swatch IS the affordance. Users
 *     see the swatch change after pick, which confirms the switch more
 *     strongly than a checkmark.
 *   - Accessible: button has `aria-label`, each menu item has a visible
 *     label, and the check mark is announced via `aria-current`.
 */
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
import { useSkin } from '@/lib/themes/provider';
import type { Skin } from '@/lib/themes/types';

/** 3-dot swatch using a skin's `preview` colours. Pure presentational. */
function SkinSwatch({ skin, size = 14 }: { skin: Skin; size?: number }) {
  const dot: React.CSSProperties = {
    width: size,
    height: size,
    borderRadius: '9999px',
    display: 'inline-block',
    boxShadow: '0 0 0 1px rgb(0 0 0 / 0.06)'
  };
  return (
    <span
      className="inline-flex items-center gap-1"
      aria-hidden
      data-testid="skin-swatch"
    >
      <span style={{ ...dot, background: skin.preview.primary }} />
      <span style={{ ...dot, background: skin.preview.accent }} />
      <span style={{ ...dot, background: skin.preview.bg }} />
    </span>
  );
}

/**
 * Pick the bilingual label for the current locale. Falls back to `en` if
 * the locale is unrecognised.
 */
function pickLabel(skin: Skin, locale: string): string {
  if (locale === 'zh-CN' || locale.startsWith('zh')) return skin.displayName.zh;
  return skin.displayName.en;
}

export function SkinSwitcher() {
  const { skin, setSkin, available } = useSkin();
  const locale = useLocale();
  // Translations are optional — the switcher ships with an English fallback
  // even if translation keys are missing, so Wave B designers can test
  // without touching messages/*.json.
  const t = useTranslations('topbar');

  // Use a safe fallback for labels that may or may not be in messages yet.
  const safe = (key: string, fallback: string): string => {
    try {
      const v = t(key);
      return v && !v.startsWith('topbar.') ? v : fallback;
    } catch {
      return fallback;
    }
  };

  const triggerLabel = safe('skin', locale.startsWith('zh') ? '主题皮肤' : 'Theme skin');
  const menuLabel = safe('skinMenu', locale.startsWith('zh') ? '选择主题' : 'Choose skin');

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={triggerLabel}
          data-testid="skin-switcher-trigger"
          className="px-2 w-auto"
        >
          <SkinSwatch skin={skin} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>{menuLabel}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {available.map((s) => {
          const active = s.id === skin.id;
          return (
            <DropdownMenuItem
              key={s.id}
              data-testid={`skin-option-${s.id}`}
              aria-current={active ? 'true' : undefined}
              onSelect={() => setSkin(s.id)}
              className="flex items-center gap-2"
            >
              <SkinSwatch skin={s} size={12} />
              <span className="flex-1 text-sm">{pickLabel(s, locale)}</span>
              {active && <span className="text-xs">✓</span>}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
