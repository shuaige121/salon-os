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
import { mockLogin } from '@/lib/auth/mock';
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
      const next = new URLSearchParams(window.location.search).get('next');
      router.replace(next && next.startsWith('/') ? next : '/dashboard');
    } finally {
      setSubmitting(false);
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
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
