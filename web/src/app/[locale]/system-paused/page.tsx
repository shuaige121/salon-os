import type { Metadata } from 'next';
import { ShieldAlert } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Salon OS · Data cleanup'
};

export default function SystemPausedPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#faf8f4] px-6 py-12 text-foreground">
      <section className="w-full max-w-xl rounded-2xl border border-black/[0.08] bg-white p-8 shadow-[0_20px_60px_-20px_rgba(60,45,35,0.18)]">
        <div className="mb-6 flex size-12 items-center justify-center rounded-xl bg-[#8a5a3b] text-white">
          <ShieldAlert className="size-6" aria-hidden />
        </div>
        <h1 className="font-display text-3xl leading-tight">Salon OS is being cleaned</h1>
        <p className="mt-4 text-sm leading-6 text-foreground-soft">
          Business pages are temporarily locked while we remove demo data and reconnect
          production-safe API contracts. Login remains available for admin checks.
        </p>
        <p className="mt-6 text-sm font-medium text-foreground">
          业务页面正在清理中。现在不会展示假会员、假员工、假报表或假 POS 数据。
        </p>
      </section>
    </main>
  );
}
