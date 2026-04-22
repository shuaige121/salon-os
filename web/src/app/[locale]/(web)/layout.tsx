import { Sidebar } from '@/components/app/sidebar';
import { TopBar } from '@/components/app/topbar';

/**
 * Desktop / tablet shell: fixed sidebar (>= lg) + sticky top bar + content
 * surface. The sidebar becomes a Sheet (drawer) below lg — see MobileNav.
 */
export default function WebLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen w-full bg-background">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="flex-1 overflow-x-hidden">{children}</main>
      </div>
    </div>
  );
}
