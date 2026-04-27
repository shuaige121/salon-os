'use client';

import { useState } from 'react';
import { Sparkles, Lock, LockKeyhole } from 'lucide-react';
import { useLocale } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useRouter } from '@/i18n/navigation';
import { apiChangePassword } from '@/lib/auth/api';
import type { Locale } from '@salon-os/shared';

/**
 * C8-D — change-password page.
 *
 * Reached by two paths:
 *   1. First login: server issued a temp session (purpose='password-change')
 *      and the login page redirected here. Middleware also auto-redirects
 *      any protected-route access while the temp session is live.
 *   2. User manually navigates while holding a full session (e.g. from a
 *      "change my password" link in account settings — not yet wired but
 *      the page accepts this flow).
 *
 * After a successful change the server re-issues a full-session cookie
 * and the client redirects to `next` (from query-string) or /dashboard.
 */
export default function ChangePasswordPage() {
  const locale = useLocale() as Locale;
  const router = useRouter();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Hard-coded zh-CN + en strings. Matches the login-page approach of
  // delegating longer copy to next-intl but keeping quick status messages
  // inline — the change-password screen is a narrow flow so we optimize
  // for shipping time rather than full i18n coverage. Follow-up contract
  // can migrate these to `messages/{zh-CN,en}/change-password.ts`.
  const L = locale === 'en' ? LABELS_EN : LABELS_ZH;

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error(L.mismatch);
      return;
    }
    if (newPassword === currentPassword) {
      toast.error(L.sameAsCurrent);
      return;
    }
    if (newPassword === '000000') {
      toast.error(L.cannotBeInitial);
      return;
    }
    if (newPassword.length < 6) {
      toast.error(L.tooShort);
      return;
    }

    setSubmitting(true);
    try {
      const result = await apiChangePassword({ currentPassword, newPassword }, locale);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(L.success);
      const next = new URLSearchParams(window.location.search).get('next');
      router.replace(next && next.startsWith('/') ? next : '/dashboard');
    } catch {
      toast.error(L.network);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#faf8f4] px-6 py-10">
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
              Salon OS · {L.group}
            </p>
            <h1 className="font-display text-4xl italic leading-none text-foreground">
              {L.title}
            </h1>
            <p className="text-sm text-foreground-soft">{L.subtitle}</p>
          </div>
        </header>

        <div className="rounded-2xl border border-black/[0.06] bg-white/70 p-8 shadow-[0_20px_60px_-20px_rgba(139,90,60,0.18)] backdrop-blur-xl">
          <form onSubmit={onSubmit} className="space-y-5" noValidate>
            <div className="space-y-2">
              <Label htmlFor="currentPassword" className="text-foreground-soft">
                {L.currentPassword}
              </Label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-foreground-soft/60"
                  aria-hidden
                  strokeWidth={1.75}
                />
                <Input
                  id="currentPassword"
                  name="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="pl-9"
                  placeholder={L.currentPlaceholder}
                  required
                  autoFocus
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="newPassword" className="text-foreground-soft">
                {L.newPassword}
              </Label>
              <div className="relative">
                <LockKeyhole
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-foreground-soft/60"
                  aria-hidden
                  strokeWidth={1.75}
                />
                <Input
                  id="newPassword"
                  name="newPassword"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="pl-9"
                  placeholder={L.newPlaceholder}
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword" className="text-foreground-soft">
                {L.confirmPassword}
              </Label>
              <div className="relative">
                <LockKeyhole
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-foreground-soft/60"
                  aria-hidden
                  strokeWidth={1.75}
                />
                <Input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="pl-9"
                  required
                />
              </div>
            </div>

            <Button
              type="submit"
              size="lg"
              className="mt-2 w-full bg-gradient-to-r from-[#a36a48] to-[#824f32] text-white shadow-md shadow-amber-900/20 transition-all hover:from-[#8d5a3c] hover:to-[#6d4126] hover:shadow-lg"
              disabled={submitting || !currentPassword || !newPassword || !confirmPassword}
            >
              {submitting ? L.submitting : L.submit}
            </Button>
            <p className="pt-2 text-center text-xs text-foreground-soft">
              {L.hint}
            </p>
          </form>
        </div>

        <p className="text-center text-[11px] text-foreground-soft/70">
          © {new Date().getFullYear()} Salon OS · Secured by Cloudflare
        </p>
      </div>
    </main>
  );
}

const LABELS_ZH = {
  group: 'Group Console',
  title: '修改密码',
  subtitle: '首次登录请将初始密码 000000 修改为您自己的密码',
  currentPassword: '当前密码',
  currentPlaceholder: '首次登录为 000000',
  newPassword: '新密码',
  newPlaceholder: '至少 6 位，不能为 000000',
  confirmPassword: '确认新密码',
  submit: '确认修改',
  submitting: '提交中…',
  hint: '修改成功后将跳转到工作台。',
  mismatch: '两次输入的新密码不一致',
  sameAsCurrent: '新密码不能与当前密码相同',
  cannotBeInitial: '新密码不能是初始密码 000000',
  tooShort: '新密码至少 6 位',
  success: '密码修改成功',
  network: '网络错误，请稍后重试'
};

const LABELS_EN = {
  group: 'Group Console',
  title: 'Change Password',
  subtitle: 'Please change the initial 000000 password on first login',
  currentPassword: 'Current Password',
  currentPlaceholder: 'Initial: 000000',
  newPassword: 'New Password',
  newPlaceholder: 'At least 6 chars, not 000000',
  confirmPassword: 'Confirm New Password',
  submit: 'Change Password',
  submitting: 'Submitting…',
  hint: 'You will be redirected to the dashboard on success.',
  mismatch: 'Passwords do not match',
  sameAsCurrent: 'New password must differ from current',
  cannotBeInitial: 'New password cannot be the initial 000000',
  tooShort: 'New password must be at least 6 chars',
  success: 'Password changed successfully',
  network: 'Network error, please retry'
};
