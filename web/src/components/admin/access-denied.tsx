'use client';

import { ShieldOff } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';

/**
 * 403 friendly page shown to staff / manager who lack coupon.create /
 * gift.create permission. Mobile-first layout.
 */
export function AccessDenied() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-5 px-4 text-center">
      <div className="rounded-full bg-accent p-4">
        <ShieldOff className="size-8 text-muted-foreground" aria-hidden />
      </div>
      <div className="space-y-1">
        <h2 className="font-display text-xl italic text-foreground">权限不足</h2>
        <p className="max-w-xs text-sm text-muted-foreground">
          此页面需要 <span className="font-mono text-xs">coupon.create</span> 或{' '}
          <span className="font-mono text-xs">gift.create</span> 权限。请联系老板或财务。
        </p>
      </div>
      <Button asChild variant="outline" size="sm">
        <Link href="/dashboard">返回首页</Link>
      </Button>
    </div>
  );
}
