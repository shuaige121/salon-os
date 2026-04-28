// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import * as ReactRuntime from 'react';
import type { ReactNode } from 'react';

type PageCase = {
  file: string;
  isClientPage: boolean;
  route: string;
  source: string;
};

type LinkProps = {
  href?: unknown;
  children?: ReactNode;
  [key: string]: unknown;
};

const appDir = path.resolve(process.cwd(), 'src/app');

(globalThis as typeof globalThis & { React?: typeof ReactRuntime }).React = ReactRuntime;

function walk(dir: string): string[] {
  return readdirSync(dir)
    .flatMap((entry) => {
      const fullPath = path.join(dir, entry);
      const stat = statSync(fullPath);
      if (stat.isDirectory()) return walk(fullPath);
      return fullPath.endsWith('/page.tsx') ? [fullPath] : [];
    })
    .sort();
}

function segmentToRoutePart(segment: string): string | null {
  if (segment.startsWith('(') && segment.endsWith(')')) return null;
  if (segment === 'page.tsx') return null;
  if (segment.startsWith('[[...') && segment.endsWith(']]')) {
    return `*${segment.slice(5, -2)}?`;
  }
  if (segment.startsWith('[...') && segment.endsWith(']')) {
    return `*${segment.slice(4, -1)}`;
  }
  if (segment.startsWith('[') && segment.endsWith(']')) {
    return `:${segment.slice(1, -1)}`;
  }
  return segment;
}

function fileToRoute(file: string): string {
  const rel = path.relative(appDir, file);
  const parts = rel
    .split(path.sep)
    .map(segmentToRoutePart)
    .filter((part): part is string => Boolean(part));
  return `/${parts.join('/')}`.replace(/\/+/g, '/');
}

function hrefToString(href: unknown): string {
  if (typeof href === 'string') return href;
  if (href && typeof href === 'object' && 'href' in href) {
    const inner = (href as { href?: unknown }).href;
    return typeof inner === 'string' ? inner : '#';
  }
  return '#';
}

const pageCases: PageCase[] = walk(appDir).map((file) => ({
  file,
  isClientPage: /^['"]use client['"];?/.test(readFileSync(file, 'utf8').trimStart()),
  route: fileToRoute(file),
  source: path.relative(process.cwd(), file)
}));

const serverPageCases = pageCases.filter((page) => !page.isClientPage);

const EXPECTED_ROUTES = [
  '/',
  '/:locale',
  '/:locale/403',
  '/:locale/admin',
  '/:locale/admin/coupons',
  '/:locale/admin/coupons/issue',
  '/:locale/admin/gifts',
  '/:locale/admin/gifts/new',
  '/:locale/admin/users',
  '/:locale/approvals',
  '/:locale/bills',
  '/:locale/bills/:sn',
  '/:locale/c',
  '/:locale/cashier',
  '/:locale/cashier/new/apply-discount',
  '/:locale/cashier/new/coupon-redeem',
  '/:locale/cashier/new/gift-redeem',
  '/:locale/change-password',
  '/:locale/complaints',
  '/:locale/complaints/:id',
  '/:locale/complaints/categories',
  '/:locale/complaints/sla',
  '/:locale/dashboard',
  '/:locale/demo',
  '/:locale/inventory',
  '/:locale/login',
  '/:locale/m',
  '/:locale/m/clock',
  '/:locale/members',
  '/:locale/members/:id',
  '/:locale/notify',
  '/:locale/reports',
  '/:locale/reports/audit',
  '/:locale/reports/compliance/cpf',
  '/:locale/reports/compliance/ir8a',
  '/:locale/reports/cpf',
  '/:locale/reports/customers/balance',
  '/:locale/reports/customers/overview',
  '/:locale/reports/customers/retention',
  '/:locale/reports/gst',
  '/:locale/reports/gst/f5',
  '/:locale/reports/ir8a',
  '/:locale/reports/pnl',
  '/:locale/reports/pnl/by-entity',
  '/:locale/reports/pnl/by-store',
  '/:locale/reports/pnl/entity',
  '/:locale/reports/pnl/monthly',
  '/:locale/reports/pnl/staff-detail',
  '/:locale/reports/revenue',
  '/:locale/reports/revenue/by-service',
  '/:locale/reports/revenue/by-staff',
  '/:locale/reports/revenue/by-store',
  '/:locale/reports/revenue/daily',
  '/:locale/reports/revenue/monthly',
  '/:locale/reports/revenue/overview',
  '/:locale/reports/revenue/payment-methods',
  '/:locale/reports/revenue/topup',
  '/:locale/reports/rfm',
  '/:locale/reports/staff',
  '/:locale/reports/staff/attendance',
  '/:locale/reports/staff/commission',
  '/:locale/reports/staff/payroll',
  '/:locale/reports/staff/performance',
  '/:locale/reports/store-pnl',
  '/:locale/schemes',
  '/:locale/schemes/card-type',
  '/:locale/schemes/commission',
  '/:locale/schemes/coupon',
  '/:locale/schemes/gift',
  '/:locale/schemes/integral',
  '/:locale/schemes/times-card',
  '/:locale/settings',
  '/:locale/settings/brands',
  '/:locale/settings/card-types',
  '/:locale/settings/cost-guard',
  '/:locale/settings/cpf',
  '/:locale/settings/departments',
  '/:locale/settings/discount-tiers',
  '/:locale/settings/entities',
  '/:locale/settings/gst',
  '/:locale/settings/opening-hours',
  '/:locale/settings/payment-methods',
  '/:locale/settings/payroll',
  '/:locale/settings/price-strategy',
  '/:locale/settings/rates',
  '/:locale/settings/roles',
  '/:locale/settings/services',
  '/:locale/settings/staff-costs',
  '/:locale/settings/stores',
  '/:locale/settings/thresholds',
  '/:locale/settings/users',
  '/:locale/share',
  '/:locale/staff',
  '/:locale/staff/:id',
  '/:locale/staff/attendance',
  '/:locale/system-paused',
  '/:locale/wa',
  '/:locale/wa/broadcast',
  '/:locale/wa/history',
  '/:locale/wa/templates'
];

vi.mock('next-intl', () => {
  const translate = (namespace?: string) => {
    const t = (key: string, values?: Record<string, unknown>) => {
      const prefix = namespace ? `${namespace}.` : '';
      if (!values) return `${prefix}${key}`;
      return `${prefix}${key}:${Object.keys(values).sort().join(',')}`;
    };
    t.rich = t;
    t.markup = t;
    t.raw = (key: string) => `${namespace ? `${namespace}.` : ''}${key}`;
    return t;
  };

  return {
    NextIntlClientProvider: ({ children }: { children: unknown }) => children,
    useLocale: () => 'zh-CN',
    useMessages: () => ({}),
    useNow: () => new Date('2026-04-28T00:00:00.000Z'),
    useTimeZone: () => 'Asia/Singapore',
    useTranslations: translate
  };
});

vi.mock('next-intl/server', () => {
  const translate = (namespace?: string) => {
    const t = (key: string, values?: Record<string, unknown>) => {
      const prefix = namespace ? `${namespace}.` : '';
      if (!values) return `${prefix}${key}`;
      return `${prefix}${key}:${Object.keys(values).sort().join(',')}`;
    };
    t.rich = t;
    t.markup = t;
    t.raw = (key: string) => `${namespace ? `${namespace}.` : ''}${key}`;
    return t;
  };

  return {
    getLocale: vi.fn(async () => 'zh-CN'),
    getMessages: vi.fn(async () => ({})),
    getTranslations: vi.fn(async (args?: { namespace?: string }) => translate(args?.namespace)),
    setRequestLocale: vi.fn()
  };
});

vi.mock('next-intl/routing', () => ({
  defineRouting: <T>(routing: T) => routing
}));

vi.mock('next/navigation', () => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
  redirect: vi.fn((target: unknown) => target),
  usePathname: vi.fn(() => '/zh-CN/dashboard'),
  useRouter: vi.fn(() => ({
    back: vi.fn(),
    forward: vi.fn(),
    prefetch: vi.fn(),
    push: vi.fn(),
    refresh: vi.fn(),
    replace: vi.fn()
  })),
  useSearchParams: vi.fn(() => new URLSearchParams())
}));

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({
    get: vi.fn(),
    getAll: vi.fn(() => []),
    has: vi.fn(() => false)
  })),
  headers: vi.fn(async () => new Headers({
    'x-user-id': 'usr_test',
    'x-user-role': 'boss',
    'x-user-store-id': 'st_001',
    'x-user-entity-ids': 'ent_001',
    'x-user-name': encodeURIComponent('Test Boss')
  }))
}));

vi.mock('@/i18n/navigation', async () => {
  const React = await vi.importActual<typeof import('react')>('react');
  const Link = ({ href, children, ...props }: LinkProps) =>
    React.createElement('a', { ...props, href: hrefToString(href) }, children);

  return {
    Link,
    getPathname: vi.fn(({ href }: { href?: unknown }) => hrefToString(href)),
    redirect: vi.fn((target: unknown) => target),
    usePathname: vi.fn(() => '/zh-CN/dashboard'),
    useRouter: vi.fn(() => ({
      back: vi.fn(),
      forward: vi.fn(),
      prefetch: vi.fn(),
      push: vi.fn(),
      refresh: vi.fn(),
      replace: vi.fn()
    }))
  };
});

describe('App Router page coverage', () => {
  it('discovers every current page route exactly once', () => {
    expect(pageCases.map((page) => page.route).sort()).toEqual(EXPECTED_ROUTES);

    const duplicatedRoutes = pageCases
      .map((page) => page.route)
      .filter((route, index, routes) => routes.indexOf(route) !== index);
    expect(duplicatedRoutes).toEqual([]);
  });

  it.each(pageCases)('$route exports a usable page component', async ({ file }) => {
    const mod = await import(/* @vite-ignore */ file);

    expect(mod).toHaveProperty('default');
    expect(typeof mod.default).toBe('function');
  });

  it.each(serverPageCases)('$route server page executes with test params', async ({ file }) => {
    const mod = await import(/* @vite-ignore */ file);
    const result = await mod.default({
      params: Promise.resolve({
        locale: 'zh-CN',
        id: 'CMP-2026-001',
        sn: 'X202604240001'
      }),
      searchParams: Promise.resolve({
        from: '/dashboard',
        reason: 'test'
      })
    });

    if (!readFileSync(file, 'utf8').includes('redirect(')) {
      expect(result).not.toBeUndefined();
    }
  });
});
