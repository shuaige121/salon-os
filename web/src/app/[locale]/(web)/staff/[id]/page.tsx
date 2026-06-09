import { ArrowLeft } from 'lucide-react';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { NationalityBadge } from '@/components/app/staff/nationality-badge';
import { NricField } from '@/components/app/staff/nric-field';
import { StaffDetailTabs } from '@/components/app/staff/staff-detail-tabs';
import { Link } from '@/i18n/navigation';
import { getEmployeeById } from '@/lib/fixtures/staff.server';
import { getStoreById } from '@/lib/fixtures/stores';
import { toClientEmployee } from '@/lib/auth/pii';

export default async function StaffDetailPage({
  params
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const employee = getEmployeeById(id);
  if (!employee) {
    notFound();
  }
  // Redact PII (full NRIC) at the server boundary before anything reaches a
  // Client Component. Only `safeEmployee` may cross into client props.
  const safeEmployee = toClientEmployee(employee);
  const t = await getTranslations({ locale, namespace: 'staff.detail' });
  const store = getStoreById(employee.primaryStoreId);

  return (
    <div className="flex flex-col gap-6 px-4 py-8 lg:px-8">
      {/* Top bar */}
      <div className="flex items-center justify-between">
        <Button asChild variant="ghost" size="sm">
          <Link href="/staff" className="inline-flex items-center gap-2">
            <ArrowLeft className="size-4" /> {t('back')}
          </Link>
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        {/* Left basic info card */}
        <Card className="h-fit">
          <CardContent className="space-y-4 p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl italic text-foreground">
                  {employee.name}
                </h1>
                <p className="mt-1 font-mono text-xs text-muted-foreground">
                  {employee.employeeCode}
                </p>
              </div>
              <Badge variant={employee.status === 'active' ? 'success' : 'outline'}>
                {employee.status === 'active' ? 'active' : 'resigned'}
              </Badge>
            </div>
            <Separator />
            <InfoRow label={t('code')} value={employee.employeeCode} mono />
            <InfoRow label={t('mobile')} value={employee.mobile} mono />
            <InfoRow label={t('store')} value={store?.name ?? '—'} />
            <InfoRow
              label={t('nationality')}
              value={<NationalityBadge nationality={employee.nationality} />}
            />
            <InfoRow label={t('hiredAt')} value={employee.hiredAt} mono />
            <InfoRow
              label={t('nric')}
              value={<NricField last4={safeEmployee.nricLast4} />}
            />
          </CardContent>
        </Card>

        {/* Right tab surface */}
        <div className="min-w-0">
          <StaffDetailTabs employee={safeEmployee} locale={locale} />
        </div>
      </div>
    </div>
  );
}

function InfoRow({
  label,
  value,
  mono
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <span className="text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span className={mono ? 'font-mono text-sm' : 'text-sm'}>{value}</span>
    </div>
  );
}
