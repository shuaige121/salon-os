'use client';

import * as React from 'react';
import { useLocale } from 'next-intl';
import { toast } from 'sonner';
import { UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { isLiveMode, apiFetch } from '@/lib/api';

const ROLES: ReadonlyArray<readonly [string, string, string]> = [
  ['staff', '员工', 'Staff'],
  ['manager', '店长', 'Manager'],
  ['finance', '财务', 'Finance'],
  ['boss', '老板', 'Boss']
];
const NATS: ReadonlyArray<readonly [string, string, string]> = [
  ['SGP', '新加坡', 'Singapore'],
  ['MYS', '马来西亚', 'Malaysia'],
  ['CHN', '中国', 'China'],
  ['other', '其他', 'Other']
];

/**
 * Creates a REAL employee + loginable user account on the self-hosted backend.
 * After success it shows the credentials so the new staff can actually sign in —
 * the whole point of the "real sandbox" demo.
 */
export function NewEmployeeDialog({ onCreated }: { onCreated?: () => void } = {}) {
  const locale = useLocale();
  const zh = locale !== 'en';
  const [open, setOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [name, setName] = React.useState('');
  const [mobile, setMobile] = React.useState('');
  const [role, setRole] = React.useState('staff');
  const [nationality, setNationality] = React.useState('SGP');
  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [created, setCreated] = React.useState<
    null | { id: string; username: string; password: string; role: string }
  >(null);

  const reset = () => {
    setName('');
    setMobile('');
    setRole('staff');
    setNationality('SGP');
    setUsername('');
    setPassword('');
    setCreated(null);
  };

  const canSubmit = name.trim().length > 0 && username.trim().length >= 3 && password.length >= 4;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    if (!isLiveMode()) {
      toast.error(zh ? '请先「进入 Demo」再新增员工' : 'Enter the demo first');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ id: string; username: string; role: string }>('/employees', {
        method: 'POST',
        body: JSON.stringify({
          name,
          mobile,
          role,
          nationality,
          username: username.trim().toLowerCase(),
          password
        })
      });
      setCreated({ id: res.id, username: res.username, password, role: res.role });
      onCreated?.();
    } catch (err) {
      const msg = (err as Error).message;
      toast.error(
        msg === 'USERNAME_TAKEN'
          ? zh
            ? '用户名已被占用'
            : 'Username already taken'
          : zh
            ? '创建失败'
            : 'Create failed'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button className="gap-2">
          <UserPlus className="size-4" />
          {zh ? '新增员工' : 'New employee'}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{zh ? '新增员工' : 'New employee'}</DialogTitle>
          <DialogDescription>
            {zh
              ? '会真的创建一个员工账户，可用下面的用户名密码登录。'
              : 'Creates a real staff account that can log in with the username/password below.'}
          </DialogDescription>
        </DialogHeader>

        {created ? (
          <div className="space-y-3">
            <p className="text-sm">
              {zh ? '✅ 员工已创建，可立即登录：' : '✅ Staff created — they can log in now:'}
            </p>
            <div className="space-y-1 rounded-md border border-border bg-surface p-4 font-mono text-sm">
              <div>{zh ? '工号' : 'ID'}: {created.id}</div>
              <div>{zh ? '登录名' : 'Username'}: {created.username}</div>
              <div>{zh ? '密码' : 'Password'}: {created.password}</div>
              <div>{zh ? '角色' : 'Role'}: {created.role}</div>
            </div>
            <p className="text-xs text-muted-foreground">
              {zh
                ? '退出登录后，在登录页用这组账号密码即可进入。'
                : 'Log out, then sign in on the login page with these.'}
            </p>
            <DialogFooter>
              <Button
                onClick={() => {
                  setOpen(false);
                  reset();
                }}
              >
                {zh ? '完成' : 'Done'}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="emp-name">{zh ? '姓名' : 'Name'}</Label>
                <Input id="emp-name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
              </div>
              <div className="space-y-2">
                <Label htmlFor="emp-mobile">{zh ? '手机' : 'Mobile'}</Label>
                <Input
                  id="emp-mobile"
                  type="tel"
                  inputMode="tel"
                  placeholder="+65 9xxx xxxx"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>{zh ? '角色（登录权限）' : 'Role (login)'}</Label>
                <Select value={role} onValueChange={setRole}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLES.map(([v, cn, en]) => (
                      <SelectItem key={v} value={v}>
                        {zh ? cn : en}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{zh ? '国籍' : 'Nationality'}</Label>
                <Select value={nationality} onValueChange={setNationality}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {NATS.map(([v, cn, en]) => (
                      <SelectItem key={v} value={v}>
                        {zh ? cn : en}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="emp-username">{zh ? '登录用户名' : 'Login username'}</Label>
                <Input
                  id="emp-username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={zh ? '至少 3 位' : 'min 3 chars'}
                  autoComplete="off"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="emp-password">{zh ? '登录密码' : 'Login password'}</Label>
                <Input
                  id="emp-password"
                  type="text"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={zh ? '至少 4 位' : 'min 4 chars'}
                  autoComplete="off"
                  required
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                {zh ? '取消' : 'Cancel'}
              </Button>
              <Button type="submit" disabled={!canSubmit || submitting}>
                {submitting ? (zh ? '创建中…' : 'Creating…') : zh ? '创建账户' : 'Create account'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
