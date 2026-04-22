/**
 * Auth route group: bare shell (no sidebar / top bar) so the login / future
 * OTP / recover-password screens can breathe. URLs stay clean:
 *   /[locale]/login
 *   /[locale]/recover  (future)
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
