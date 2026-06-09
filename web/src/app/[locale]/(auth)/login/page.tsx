'use client';

import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useRouter } from '@/i18n/navigation';
import { mockLogin, demoLogin } from '@/lib/auth/mock';
import type { Role } from '@salon-os/shared';
import type { Locale } from '@salon-os/shared';

/**
 * Login page. Design lifted almost verbatim from DESIGN-SYSTEM.md §5 —
 * centered card, Fraunces italic "早上好" display, cinnamon primary CTA.
 * Real auth arrives in C8 (backend). For now any credentials are accepted
 * and role is inferred from the mobile prefix (see mock.ts).
 */
export default function LoginPage() {
  const t = useTranslations('login');
  const locale = useLocale() as Locale;
  const router = useRouter();

  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const session = mockLogin({ mobile, password, locale });
      toast.success(`Welcome, ${session.role}`);
      // Internal same-origin path only — reject //evil.com and /\evil.com.
      const raw = new URLSearchParams(window.location.search).get('next');
      const safe =
        !!raw && raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/\\');
      // Strip a leading locale segment: this i18n-aware router re-adds the active
      // locale, so a stored "/zh-CN/..." would become "/zh-CN/zh-CN/..." (404).
      const dest = safe ? raw.replace(/^\/(zh-CN|en)(?=\/|$)/, '') || '/dashboard' : '/dashboard';
      router.replace(dest);
    } finally {
      setSubmitting(false);
    }
  };

  const [demoing, setDemoing] = useState(false);
  const onDemo = async (role: Role) => {
    setDemoing(true);
    try {
      await demoLogin(role);
      router.replace('/dashboard');
    } catch {
      toast.error(locale === 'en' ? 'Demo is temporarily unavailable' : 'Demo 暂时不可用');
      setDemoing(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 py-10">
      <div className="w-full max-w-md space-y-8">
        <header className="space-y-3 text-center">
          <div className="mx-auto inline-flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Sparkles className="size-5" aria-hidden />
          </div>
          <h1 className="font-display text-5xl italic text-foreground leading-none">
            {t('title')}
          </h1>
          <p className="text-foreground-soft">{t('subtitle')}</p>
        </header>

        <Card className="rounded-lg shadow-sm">
          <CardContent className="p-8">
            <form onSubmit={onSubmit} className="space-y-5" noValidate>
              <div className="space-y-2">
                <Label htmlFor="mobile">{t('mobile')}</Label>
                <Input
                  id="mobile"
                  name="mobile"
                  type="tel"
                  autoComplete="tel"
                  placeholder={t('mobilePlaceholder')}
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">{t('password')}</Label>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={submitting || !mobile || !password}
              >
                {t('submit')}
              </Button>
              <p className="pt-2 text-center text-xs text-muted-foreground">
                {t('hint')}
              </p>

              <div className="flex items-center gap-3 pt-1 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                {locale === 'en' ? 'or' : '或'}
                <span className="h-px flex-1 bg-border" />
              </div>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="w-full"
                disabled={demoing}
                onClick={() => onDemo('boss')}
              >
                {demoing
                  ? locale === 'en'
                    ? 'Entering…'
                    : '进入中…'
                  : locale === 'en'
                    ? 'Enter live demo (no signup)'
                    : '进入 Demo（无需注册）'}
              </Button>
              <div className="flex items-center justify-center gap-3 text-xs text-muted-foreground">
                <span>{locale === 'en' ? 'or as' : '或以'}</span>
                <button
                  type="button"
                  className="underline underline-offset-2 hover:text-foreground disabled:opacity-50"
                  disabled={demoing}
                  onClick={() => onDemo('finance')}
                >
                  {locale === 'en' ? 'Finance' : '财务'}
                </button>
                <button
                  type="button"
                  className="underline underline-offset-2 hover:text-foreground disabled:opacity-50"
                  disabled={demoing}
                  onClick={() => onDemo('staff')}
                >
                  {locale === 'en' ? 'Staff' : '员工'}
                </button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
