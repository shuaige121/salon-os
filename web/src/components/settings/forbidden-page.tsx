'use client';

import { ShieldOff } from 'lucide-react';
import type { Role } from '@salon-os/shared';

interface Props {
  requiredRoles: Role[];
  currentRole: Role;
}

export function ForbiddenPage({ requiredRoles, currentRole }: Props) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-20 text-center">
      <ShieldOff className="size-10 text-muted-foreground" />
      <h2 className="text-xl font-semibold text-foreground">权限不足</h2>
      <p className="max-w-sm text-sm text-foreground-soft">
        当前角色 <span className="font-mono font-medium">{currentRole}</span> 无权访问此页面。
        <br />
        需要角色：{requiredRoles.join(' / ')}
      </p>
    </div>
  );
}
