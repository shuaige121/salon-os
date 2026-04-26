/**
 * Staff layout.
 *
 * Polish-5 (2026-04-24) — new file. Before this contract the staff list +
 * staff detail pages had no layout-level guard, so a user hitting `/staff`
 * without `employees.read` (e.g. a customer or a role that ships without the
 * key) rendered the full filter bar + table shell and then showed an error
 * card when the data fetch 403'd. We now short-circuit the whole subtree to
 * the shared "权限不足" deny screen via <PermissionGuard>. The existing list
 * page + detail page files are untouched — the layout simply wraps their
 * output.
 */
import type { ReactNode } from 'react';
import { PermissionGuard } from '@/components/app/permission-guard';

export default function StaffLayout({ children }: { children: ReactNode }) {
  return <PermissionGuard required="employees.read">{children}</PermissionGuard>;
}
