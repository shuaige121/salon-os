'use client';

import { useState } from 'react';
import { Sparkles, Lock, User2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useRouter } from '@/i18n/navigation';
import { apiLogin } from '@/lib/auth/api';
import type { Locale } from '@salon-os/shared';

// DEMO-ONLY：演示模式开关（构建时内联）。打开后登录框预填 demo 账密，且
// 任意输入都直接以 boss 身份登入（走 /api/demo-login 签真 JWT），不打真实后端。
// 生产正式部署不设此变量即恢复真实登录。
const DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === '1';

export default function LoginPage() {
  const t = useTranslations('login');
  const locale = useLocale() as Locale;
  const router = useRouter();

  const [loginName, setLoginName] = useState(DEMO ? 'demo' : '');
  const [password, setPassword] = useState(DEMO ? 'demo' : '');
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // 演示模式：忽略输入，直接以 boss 身份进入（cookie 由 demo-login 路由签发）。
    if (DEMO) {
      setSubmitting(true);
      window.location.assign(`/api/demo-login?role=boss&locale=${locale}`);
      return;
    }
    setSubmitting(true);
    try {
      const result = await apiLogin({ login_name: loginName, password, locale });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(`${t('welcome')}, ${result.name}`);
      const next = new URLSearchParams(window.location.search).get('next');
      // C8-D — server signals the user is still on the initial `000000`
      // password; route them to /change-password before anything else.
      // Middleware would redirect anyway, but doing it here avoids a
      // flash of /dashboard. Preserve the original `next` so after the
      // change the user lands on their intended page.
      if (result.mustChangePassword) {
        const target = next && next.startsWith('/')
          ? `/change-password?next=${encodeURIComponent(next)}`
          : '/change-password';
        router.replace(target);
        return;
      }
      router.replace(next && next.startsWith('/') ? next : '/dashboard');
    } catch {
      toast.error(t('networkError'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#faf8f4] px-6 py-10">
      {/* Soft multi-layer gradient backdrop — reads premium without being loud */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_20%_20%,rgba(218,165,107,0.18),transparent_55%),radial-gradient(circle_at_80%_10%,rgba(196,143,107,0.14),transparent_50%),radial-gradient(circle_at_50%_95%,rgba(220,190,150,0.22),transparent_60%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.035] [background-image:linear-gradient(to_right,#000_1px,transparent_1px),linear-gradient(to_bottom,#000_1px,transparent_1px)] [background-size:36px_36px]"
      />

      <div className="w-full max-w-md space-y-10">
        <header className="space-y-4 text-center">
          <div className="mx-auto inline-flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#c48f6b] to-[#8a5a3b] text-white shadow-lg shadow-amber-900/20 ring-1 ring-black/5">
            <Sparkles className="size-7" aria-hidden strokeWidth={1.5} />
          </div>
          <div className="space-y-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-foreground-soft">
              Salon OS · Group Console
            </p>
            <h1 className="font-display text-5xl italic leading-none text-foreground">
              {t('title')}
            </h1>
            <p className="text-sm text-foreground-soft">{t('subtitle')}</p>
          </div>
        </header>

        <div className="rounded-2xl border border-black/[0.06] bg-white/70 p-8 shadow-[0_20px_60px_-20px_rgba(139,90,60,0.18)] backdrop-blur-xl">
          <form onSubmit={onSubmit} className="space-y-5" noValidate>
            <div className="space-y-2">
              <Label htmlFor="loginName" className="text-foreground-soft">
                {t('account')}
              </Label>
              <div className="relative">
                <User2
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-foreground-soft/60"
                  aria-hidden
                  strokeWidth={1.75}
                />
                <Input
                  id="loginName"
                  name="loginName"
                  type="text"
                  autoComplete="username"
                  placeholder={t('accountPlaceholder')}
                  value={loginName}
                  onChange={(e) => setLoginName(e.target.value)}
                  className="pl-9"
                  required
                  autoFocus
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="password" className="text-foreground-soft">
                {t('password')}
              </Label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-foreground-soft/60"
                  aria-hidden
                  strokeWidth={1.75}
                />
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-9"
                  required
                />
              </div>
            </div>
            <Button
              type="submit"
              size="lg"
              className="mt-2 w-full bg-gradient-to-r from-[#a36a48] to-[#824f32] text-white shadow-md shadow-amber-900/20 transition-all hover:from-[#8d5a3c] hover:to-[#6d4126] hover:shadow-lg"
              disabled={submitting || !loginName || !password}
            >
              {submitting ? t('submitting') : t('submit')}
            </Button>
            <p className="pt-2 text-center text-xs text-foreground-soft">
              {t('hint')}
            </p>
            {DEMO && (
              <div className="mt-2 rounded-lg border border-amber-300/50 bg-amber-50/70 px-4 py-3 text-center text-xs text-amber-900">
                {locale === 'en' ? (
                  <>
                    <strong>Demo mode</strong> · credentials are pre-filled —
                    any input logs you in. Sample data only (2 stores, staff &
                    customers). Switch role:{' '}
                    <code>/api/demo-login?role=finance|manager|staff</code>
                  </>
                ) : (
                  <>
                    <strong>演示模式</strong> · 账号密码已预填，随便输入都能进入。
                    数据均为示例（2 家门店、多种员工与客户）。切换角色：
                    <code>/api/demo-login?role=finance|manager|staff</code>
                  </>
                )}
              </div>
            )}
          </form>
        </div>

        <p className="text-center text-[11px] text-foreground-soft/70">
          © {new Date().getFullYear()} Salon OS · Secured by Cloudflare
        </p>
      </div>
    </main>
  );
}
