/**
 * Mobile PWA shell — stripped down for iPhone SE 375×667 first. No fixed
 * sidebar, no topbar. Individual pages render their own `SafeBottomPad` to
 * respect `env(safe-area-inset-bottom)` per DESIGN-SYSTEM §6.
 */
export default function MobileLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background" data-surface="mobile">
      <div className="mx-auto max-w-md px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(0.5rem,env(safe-area-inset-top))]">
        {children}
      </div>
    </div>
  );
}
