'use client';

/**
 * P5-B4 · Settings → Users (live CRUD).
 *
 * Replaces the previous fixture-driven implementation that accepted
 * `{ users: UserRow[] }` from the server page. Now self-contained:
 *
 *   - `useUsers()` drives the paginated list + filters.
 *   - `useUser(id)` hydrates the detail drawer (phone/email/scope).
 *   - `useCreateUser()` / `useUpdateUser()` / `useDeactivateUser()` /
 *     `useReactivateUser()` mutate and invalidate.
 *   - `apiAdminResetPassword` (C8-D) stays the channel for password reset.
 *
 * Design notes:
 *   - No hard-delete — see user memory `feedback_never_delete_employees`.
 *     The UI exposes "Deactivate" (status→inactive) and "Reactivate"; never
 *     a destructive DELETE.
 *   - Filter bar uses three selects (role + status + store placeholder) +
 *     a search box that hits login_name / email / phone digits / id prefix.
 *   - Create modal collects login_name + role + optional phone/email +
 *     optional scope_store_id; on success shows the initial password in a
 *     one-time toast (same affordance as the admin-reset dialog).
 *   - Old `UserRow` legacy fixture type is no longer imported — we ride on
 *     `UserRowWire` straight from `@/hooks/use-users`.
 */

import { useMemo, useState } from 'react';
import {
  KeyRound,
  Lock,
  Unlock,
  UserCheck,
  UserPlus,
  UserX,
  UserCog
} from 'lucide-react';
import { useLocale } from 'next-intl';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { apiAdminResetPassword } from '@/lib/auth/api';
import {
  useCreateUser,
  useDeactivateUser,
  useReactivateUser,
  useUpdateUser,
  useUser,
  useUsers,
  type UserRowWire
} from '@/hooks/use-users';
import type { Locale } from '@salon-os/shared';

const ROLE_LABELS: Record<UserRowWire['kind'], string> = {
  boss: 'Boss',
  finance: '财务',
  manager: '店长',
  staff: '员工',
  customer: '客户'
};

const ROLE_BADGE_CLASS: Record<UserRowWire['kind'], string> = {
  boss: 'bg-primary text-primary-foreground',
  finance: 'bg-info/20 text-info',
  manager: 'bg-warn/20 text-warn-foreground',
  staff: 'bg-accent text-foreground',
  customer: 'bg-muted text-muted-foreground'
};

const ROLE_OPTIONS: { value: UserRowWire['kind']; label: string }[] = [
  { value: 'boss', label: 'Boss' },
  { value: 'finance', label: '财务 Finance' },
  { value: 'manager', label: '店长 Manager' },
  { value: 'staff', label: '员工 Staff' },
  { value: 'customer', label: '客户 Customer' }
];

const STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: 'active', label: '活跃 Active' },
  { value: 'inactive', label: '停用 Inactive' },
  { value: 'locked', label: '锁定 Locked' },
  { value: 'disabled', label: '禁用 Disabled' }
];

interface ResetTarget {
  user: UserRowWire;
  submitting: boolean;
}

interface DeactivateTarget {
  user: UserRowWire;
  submitting: boolean;
}

// One-time show of a freshly-issued password. The modal surface is identical
// to the admin-reset flow so operators see one consistent "relay this to
// the user" UI whether creating or resetting.
interface InitialPwdReveal {
  username: string;
  password: string;
}

export function UsersClient() {
  const locale = useLocale() as Locale;

  // ── List filters ─────────────────────────────────────────────────────
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const query = useUsers({
    q: search,
    role: roleFilter === 'all' ? undefined : roleFilter,
    status: statusFilter === 'all' ? undefined : statusFilter,
    page,
    limit: pageSize
  });

  const users = query.data?.items ?? [];
  const totalRows = query.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));

  // ── Dialog / drawer state ────────────────────────────────────────────
  const [resetTarget, setResetTarget] = useState<ResetTarget | null>(null);
  const [deactivateTarget, setDeactivateTarget] =
    useState<DeactivateTarget | null>(null);
  const [detailUserId, setDetailUserId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [initialPwd, setInitialPwd] = useState<InitialPwdReveal | null>(null);

  const createMut = useCreateUser();
  const updateMut = useUpdateUser();
  const deactivateMut = useDeactivateUser();
  const reactivateMut = useReactivateUser();

  const handleReset = async () => {
    if (!resetTarget) return;
    setResetTarget({ ...resetTarget, submitting: true });
    try {
      const result = await apiAdminResetPassword(resetTarget.user.id, locale);
      if (!result.ok) {
        toast.error(result.message);
        setResetTarget({ ...resetTarget, submitting: false });
        return;
      }
      toast.success(
        locale === 'en'
          ? `Reset to ${result.initialPassword}. Notify the user to change it on next login.`
          : `已重置为 ${result.initialPassword}，请告知用户下次登录时修改。`
      );
      setResetTarget(null);
    } catch {
      toast.error(locale === 'en' ? 'Network error' : '网络错误');
      setResetTarget({ ...resetTarget, submitting: false });
    }
  };

  const handleDeactivate = async () => {
    if (!deactivateTarget) return;
    setDeactivateTarget({ ...deactivateTarget, submitting: true });
    try {
      await deactivateMut.mutateAsync(deactivateTarget.user.id);
      toast.success(
        locale === 'en' ? 'User deactivated' : '用户已停用'
      );
      setDeactivateTarget(null);
    } catch (e) {
      const msg =
        e instanceof Error ? e.message : locale === 'en' ? 'Failed' : '停用失败';
      toast.error(msg);
      setDeactivateTarget({ ...deactivateTarget, submitting: false });
    }
  };

  const handleReactivate = async (user: UserRowWire) => {
    try {
      await reactivateMut.mutateAsync(user.id);
      toast.success(locale === 'en' ? 'User reactivated' : '用户已恢复');
    } catch (e) {
      const msg =
        e instanceof Error ? e.message : locale === 'en' ? 'Failed' : '恢复失败';
      toast.error(msg);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          placeholder={
            locale === 'en' ? 'Search login / phone / email' : '搜索账号 / 手机 / 邮箱'
          }
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="max-w-xs rounded-sm text-sm"
        />
        <Select
          value={roleFilter}
          onValueChange={(v) => {
            setRoleFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="h-9 w-[140px] text-sm">
            <SelectValue placeholder={locale === 'en' ? 'Role' : '角色'} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{locale === 'en' ? 'All roles' : '全部角色'}</SelectItem>
            {ROLE_OPTIONS.map((r) => (
              <SelectItem key={r.value} value={r.value}>
                {r.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={statusFilter}
          onValueChange={(v) => {
            setStatusFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="h-9 w-[140px] text-sm">
            <SelectValue placeholder={locale === 'en' ? 'Status' : '状态'} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{locale === 'en' ? 'All status' : '全部状态'}</SelectItem>
            {STATUS_OPTIONS.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex-1" />
        <Button
          size="sm"
          onClick={() => setCreateOpen(true)}
          className="gap-1"
        >
          <UserPlus className="size-4" />
          {locale === 'en' ? 'Add user' : '添加用户'}
        </Button>
      </div>

      {query.isLoading && (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {locale === 'en' ? 'Loading…' : '加载中…'}
        </p>
      )}

      {query.isError && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="p-3 text-sm text-destructive">
            {locale === 'en'
              ? `Failed to load users: ${query.error?.message ?? 'unknown'}`
              : `加载失败：${query.error?.message ?? '未知错误'}`}
          </CardContent>
        </Card>
      )}

      {query.isSuccess && (
        <div className="space-y-2">
          {users.map((user) => (
            <Card key={user.id} className="rounded-lg border shadow-sm">
              <CardContent className="flex items-center justify-between gap-3 p-3">
                <button
                  type="button"
                  className="flex items-center gap-3 text-left"
                  onClick={() => setDetailUserId(user.id)}
                >
                  <UserCheck className="size-4 shrink-0 text-primary" />
                  <div>
                    <p className="font-mono text-sm font-medium">{user.username}</p>
                    {user.linked_staff_id && (
                      <p className="text-xs text-muted-foreground">
                        {locale === 'en' ? 'staff ' : '员工 '}
                        {user.linked_staff_id}
                      </p>
                    )}
                    {user.last_login_at && (
                      <p className="text-xs text-muted-foreground">
                        {locale === 'en' ? 'last login: ' : '上次登录: '}
                        {user.last_login_at.slice(0, 10)}
                      </p>
                    )}
                  </div>
                </button>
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
                      <Lock className="size-3" /> {user.status}
                    </Badge>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1 text-xs"
                    onClick={() => setResetTarget({ user, submitting: false })}
                    aria-label={locale === 'en' ? 'Reset password' : '重置密码'}
                  >
                    <KeyRound className="size-3" />
                    {locale === 'en' ? 'Reset' : '重置'}
                  </Button>
                  {user.active ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1 text-xs text-destructive"
                      onClick={() => setDeactivateTarget({ user, submitting: false })}
                      aria-label={locale === 'en' ? 'Deactivate' : '停用'}
                    >
                      <UserX className="size-3" />
                      {locale === 'en' ? 'Deactivate' : '停用'}
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1 text-xs"
                      onClick={() => handleReactivate(user)}
                      disabled={reactivateMut.isPending}
                      aria-label={locale === 'en' ? 'Reactivate' : '恢复'}
                    >
                      <UserCog className="size-3" />
                      {locale === 'en' ? 'Reactivate' : '恢复'}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
          {users.length === 0 && !query.isFetching && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {locale === 'en' ? 'No users match the filter.' : '没有匹配的用户'}
            </p>
          )}

          {totalRows > 0 && (
            <div className="flex items-center justify-between gap-2 pt-2 text-xs text-muted-foreground">
              <span>
                {locale === 'en'
                  ? `Page ${page} / ${totalPages} · total ${totalRows}`
                  : `第 ${page} / ${totalPages} 页 · 共 ${totalRows} 条`}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  {locale === 'en' ? 'Prev' : '上一页'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  {locale === 'en' ? 'Next' : '下一页'}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Reset-password confirm dialog */}
      <Dialog
        open={resetTarget !== null}
        onOpenChange={(next) => {
          if (!next && resetTarget && !resetTarget.submitting) {
            setResetTarget(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {locale === 'en' ? 'Reset user password?' : '确认重置密码？'}
            </DialogTitle>
            <DialogDescription>
              {resetTarget ? (
                locale === 'en' ? (
                  <>
                    The password for <span className="font-mono">{resetTarget.user.username}</span>
                    {' '}will be reset to <span className="font-mono">000000</span>. The user will
                    be forced to change it on next login.
                  </>
                ) : (
                  <>
                    将把 <span className="font-mono">{resetTarget.user.username}</span>
                    {' '}的密码重置为 <span className="font-mono">000000</span>，下次登录需强制修改。
                  </>
                )
              ) : null}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setResetTarget(null)}
              disabled={resetTarget?.submitting}
            >
              {locale === 'en' ? 'Cancel' : '取消'}
            </Button>
            <Button onClick={handleReset} disabled={!resetTarget || resetTarget.submitting}>
              {resetTarget?.submitting
                ? locale === 'en'
                  ? 'Resetting…'
                  : '重置中…'
                : locale === 'en'
                  ? 'Confirm reset'
                  : '确认重置'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Deactivate confirm dialog */}
      <Dialog
        open={deactivateTarget !== null}
        onOpenChange={(next) => {
          if (!next && deactivateTarget && !deactivateTarget.submitting) {
            setDeactivateTarget(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {locale === 'en' ? 'Deactivate user?' : '确认停用用户？'}
            </DialogTitle>
            <DialogDescription>
              {deactivateTarget ? (
                locale === 'en' ? (
                  <>
                    <span className="font-mono">{deactivateTarget.user.username}</span>{' '}
                    will be soft-deactivated (status = inactive). Login is
                    blocked; the row is preserved so order / attendance
                    history keeps working. Reactivate anytime.
                  </>
                ) : (
                  <>
                    将把 <span className="font-mono">{deactivateTarget.user.username}</span>{' '}
                    软停用（状态 = inactive）。登录将被拒绝；历史订单 / 考勤仍保留，可随时恢复。
                  </>
                )
              ) : null}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeactivateTarget(null)}
              disabled={deactivateTarget?.submitting}
            >
              {locale === 'en' ? 'Cancel' : '取消'}
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeactivate}
              disabled={!deactivateTarget || deactivateTarget.submitting}
            >
              {deactivateTarget?.submitting
                ? locale === 'en'
                  ? 'Deactivating…'
                  : '停用中…'
                : locale === 'en'
                  ? 'Confirm deactivate'
                  : '确认停用'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detail drawer / edit */}
      <UserDetailDialog
        id={detailUserId}
        onClose={() => setDetailUserId(null)}
        updateMut={updateMut}
        locale={locale}
      />

      {/* Create-user dialog */}
      <CreateUserDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        createMut={createMut}
        onCreated={(username, password) => {
          setInitialPwd({ username, password });
        }}
        locale={locale}
      />

      {/* Initial-password one-time reveal */}
      <Dialog
        open={initialPwd !== null}
        onOpenChange={(next) => {
          if (!next) setInitialPwd(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {locale === 'en' ? 'Initial password created' : '已生成初始密码'}
            </DialogTitle>
            <DialogDescription>
              {initialPwd ? (
                locale === 'en' ? (
                  <>
                    Tell <span className="font-mono">{initialPwd.username}</span>{' '}
                    their initial password is{' '}
                    <span className="font-mono text-lg">{initialPwd.password}</span>.
                    They will be forced to change it on first login. This
                    dialog will NOT be shown again.
                  </>
                ) : (
                  <>
                    请告知 <span className="font-mono">{initialPwd.username}</span>{' '}
                    初始密码为{' '}
                    <span className="font-mono text-lg">{initialPwd.password}</span>，
                    首次登录需强制修改。本窗口关闭后不再显示。
                  </>
                )
              ) : null}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setInitialPwd(null)}>
              {locale === 'en' ? 'I noted it down' : '我已记下'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Subcomponents
// ──────────────────────────────────────────────────────────────────────────

function CreateUserDialog({
  open,
  onClose,
  createMut,
  onCreated,
  locale
}: {
  open: boolean;
  onClose: () => void;
  createMut: ReturnType<typeof useCreateUser>;
  onCreated: (username: string, password: string) => void;
  locale: Locale;
}) {
  const [loginName, setLoginName] = useState('');
  const [role, setRole] = useState<string>('staff');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [scopeStore, setScopeStore] = useState('');

  const reset = () => {
    setLoginName('');
    setRole('staff');
    setPhone('');
    setEmail('');
    setEmployeeId('');
    setScopeStore('');
  };

  const handleCreate = async () => {
    if (!loginName.trim()) {
      toast.error(locale === 'en' ? 'Login name required' : '请输入账号');
      return;
    }
    try {
      const res = await createMut.mutateAsync({
        login_name: loginName.trim(),
        role,
        employee_id: employeeId.trim() || null,
        phone_e164: phone.trim() || null,
        email: email.trim() || null,
        scope_store_id: scopeStore.trim() || null
      });
      onCreated(res.user.username, res.initial_password);
      toast.success(locale === 'en' ? 'User created' : '用户已创建');
      reset();
      onClose();
    } catch (e) {
      const msg =
        e instanceof Error
          ? e.message
          : locale === 'en'
            ? 'Create failed'
            : '创建失败';
      toast.error(msg);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !createMut.isPending) {
          reset();
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {locale === 'en' ? 'Add user' : '添加用户'}
          </DialogTitle>
          <DialogDescription>
            {locale === 'en'
              ? 'Creates a sys_users row. Initial password 000000 — user must change on first login.'
              : '创建 sys_users 记录。初始密码 000000，首次登录需修改。'}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <label className="text-xs text-muted-foreground">
              {locale === 'en' ? 'Login name *' : '账号 *'}
            </label>
            <Input
              value={loginName}
              onChange={(e) => setLoginName(e.target.value)}
              placeholder="90010001"
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">
              {locale === 'en' ? 'Role *' : '角色 *'}
            </label>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLE_OPTIONS.map((r) => (
                  <SelectItem key={r.value} value={r.value}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-muted-foreground">
                {locale === 'en' ? 'Phone (E.164)' : '手机号'}
              </label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+6591234567"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">
                {locale === 'en' ? 'Email' : '邮箱'}
              </label>
              <Input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-muted-foreground">
                {locale === 'en' ? 'Linked staff id' : '关联员工 ID'}
              </label>
              <Input
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                placeholder="emp-joe"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">
                {locale === 'en' ? 'Scope store id' : '门店范围 ID'}
              </label>
              <Input
                value={scopeStore}
                onChange={(e) => setScopeStore(e.target.value)}
                placeholder="store-1"
              />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              reset();
              onClose();
            }}
            disabled={createMut.isPending}
          >
            {locale === 'en' ? 'Cancel' : '取消'}
          </Button>
          <Button onClick={handleCreate} disabled={createMut.isPending}>
            {createMut.isPending
              ? locale === 'en'
                ? 'Creating…'
                : '创建中…'
              : locale === 'en'
                ? 'Create'
                : '创建'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function UserDetailDialog({
  id,
  onClose,
  updateMut,
  locale
}: {
  id: string | null;
  onClose: () => void;
  updateMut: ReturnType<typeof useUpdateUser>;
  locale: Locale;
}) {
  const detailQuery = useUser(id);
  const user = detailQuery.data?.user;
  const [draftRole, setDraftRole] = useState<string>('staff');
  const [draftStatus, setDraftStatus] = useState<string>('active');
  const [draftPhone, setDraftPhone] = useState('');
  const [draftEmail, setDraftEmail] = useState('');
  const [draftScope, setDraftScope] = useState('');

  // Sync draft state whenever the user changes.
  useMemo(() => {
    if (user) {
      setDraftRole(user.kind);
      setDraftStatus(user.status);
      setDraftPhone(user.phone_e164 ?? '');
      setDraftEmail(user.email ?? '');
      setDraftScope(user.scope_store_id ?? '');
    }
  }, [user]);

  const handleSave = async () => {
    if (!user) return;
    try {
      await updateMut.mutateAsync({
        id: user.id,
        role: draftRole,
        status: draftStatus,
        phone_e164: draftPhone.trim() || null,
        email: draftEmail.trim() || null,
        scope_store_id: draftScope.trim() || null
      });
      toast.success(locale === 'en' ? 'User updated' : '用户已更新');
      onClose();
    } catch (e) {
      const msg =
        e instanceof Error
          ? e.message
          : locale === 'en'
            ? 'Update failed'
            : '更新失败';
      toast.error(msg);
    }
  };

  return (
    <Dialog
      open={id !== null}
      onOpenChange={(next) => {
        if (!next && !updateMut.isPending) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {locale === 'en' ? 'User detail' : '用户详情'}
          </DialogTitle>
          <DialogDescription>
            {user?.username
              ? `${user.username} · ${user.id}`
              : locale === 'en'
                ? 'Loading…'
                : '加载中…'}
          </DialogDescription>
        </DialogHeader>
        {user && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-muted-foreground">
                  {locale === 'en' ? 'Role' : '角色'}
                </label>
                <Select value={draftRole} onValueChange={setDraftRole}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLE_OPTIONS.map((r) => (
                      <SelectItem key={r.value} value={r.value}>
                        {r.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground">
                  {locale === 'en' ? 'Status' : '状态'}
                </label>
                <Select value={draftStatus} onValueChange={setDraftStatus}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_OPTIONS.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground">
                {locale === 'en' ? 'Phone' : '手机'}
              </label>
              <Input
                value={draftPhone}
                onChange={(e) => setDraftPhone(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">
                {locale === 'en' ? 'Email' : '邮箱'}
              </label>
              <Input
                value={draftEmail}
                onChange={(e) => setDraftEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">
                {locale === 'en' ? 'Scope store' : '门店范围'}
              </label>
              <Input
                value={draftScope}
                onChange={(e) => setDraftScope(e.target.value)}
              />
            </div>
            <div className="rounded-md bg-muted/40 p-2 text-xs text-muted-foreground">
              <p>
                {locale === 'en' ? 'Last login: ' : '上次登录：'}
                {user.last_login_at ?? '—'}
              </p>
              <p>
                {locale === 'en' ? 'Password changed: ' : '密码上次修改：'}
                {user.password_changed_at ??
                  (locale === 'en' ? 'never (still 000000)' : '从未（仍为 000000）')}
              </p>
              <p>
                {locale === 'en' ? 'Linked staff: ' : '关联员工：'}
                {user.linked_staff_id ?? '—'}
              </p>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={updateMut.isPending}>
            {locale === 'en' ? 'Close' : '关闭'}
          </Button>
          <Button onClick={handleSave} disabled={!user || updateMut.isPending}>
            {updateMut.isPending
              ? locale === 'en'
                ? 'Saving…'
                : '保存中…'
              : locale === 'en'
                ? 'Save'
                : '保存'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
