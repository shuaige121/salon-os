'use client';

import { useState } from 'react';
import { Lock, Unlock, UserCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { UserRow } from '@/lib/fixtures/settings';

const ROLE_LABELS: Record<UserRow['kind'], string> = {
  boss: 'Boss',
  finance: '财务',
  manager: '店长',
  staff: '员工',
  customer: '客户'
};

const ROLE_BADGE_CLASS: Record<UserRow['kind'], string> = {
  boss: 'bg-primary text-primary-foreground',
  finance: 'bg-info/20 text-info',
  manager: 'bg-warn/20 text-warn-foreground',
  staff: 'bg-accent text-foreground',
  customer: 'bg-muted text-muted-foreground'
};

interface Props {
  users: UserRow[];
}

export function UsersClient({ users }: Props) {
  const [search, setSearch] = useState('');

  const filtered = users.filter(
    (u) =>
      u.username.includes(search) ||
      u.kind.includes(search.toLowerCase()) ||
      ROLE_LABELS[u.kind].includes(search)
  );

  return (
    <div className="space-y-4">
      <Input
        placeholder="搜索用户名 / 角色"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="max-w-xs rounded-sm text-sm"
      />

      <div className="space-y-2">
        {filtered.map((user) => (
          <Card key={user.id} className="rounded-lg border shadow-sm">
            <CardContent className="flex items-center justify-between gap-3 p-3">
              <div className="flex items-center gap-3">
                <UserCheck className="size-4 shrink-0 text-primary" />
                <div>
                  <p className="font-mono text-sm font-medium">{user.username}</p>
                  {user.linked_staff_id && (
                    <p className="text-xs text-muted-foreground">员工 {user.linked_staff_id}</p>
                  )}
                  {user.last_login_at && (
                    <p className="text-xs text-muted-foreground">
                      上次登录: {user.last_login_at.slice(0, 10)}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge className={`text-xs ${ROLE_BADGE_CLASS[user.kind]}`}>
                  {ROLE_LABELS[user.kind]}
                </Badge>
                {user.active ? (
                  <Badge variant="outline" className="gap-1 text-xs text-success">
                    <Unlock className="size-3" /> 活跃
                  </Badge>
                ) : (
                  <Badge variant="outline" className="gap-1 text-xs text-destructive">
                    <Lock className="size-3" /> 锁定
                  </Badge>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
        {filtered.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">没有匹配的用户</p>
        )}
      </div>
    </div>
  );
}
