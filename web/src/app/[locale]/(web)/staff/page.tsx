import { getTranslations } from 'next-intl/server';
import { StaffListClient } from '@/components/app/staff/staff-list-client';
import { STAFF_FIXTURES } from '@/lib/fixtures/staff.server';
import { STORE_FIXTURES } from '@/lib/fixtures/stores';

/**
 * /staff — employee directory.
 *
 * Page is an RSC that reads the session (role) server-side and passes the
 * fixture set to the client for interactive filters. Real list (with server
 * pagination) lands with the C-B1 Hono route `/storeApp/employee/page`.
 */
export default async function StaffListPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'staff' });

  const employees = STAFF_FIXTURES.map((e) => ({
    id: e.id,
    employeeCode: e.employeeCode,
    name: e.name,
    mobile: e.mobile,
    primaryStoreId: e.primaryStoreId,
    nationality: e.nationality,
    status: e.status,
    monthlyBaseCents: e.monthlyBaseCents
  }));

  const stores = STORE_FIXTURES.map((s) => ({ id: s.id, name: s.name, code: s.code }));

  return (
    <div className="flex flex-col gap-6 px-4 py-8 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-4xl italic text-foreground lg:text-5xl">
            {t('title')}
          </h1>
        </div>
      </header>
      <StaffListClient employees={employees} stores={stores} locale={locale} />
    </div>
  );
}
