import { getTranslations } from 'next-intl/server';
import { Card, CardContent, CardTitle } from '@/components/ui/card';
import { Link } from '@/i18n/navigation';
import {
  Building2, Users, Store, Tag, Layers, CreditCard,
  Clock, Percent, ShieldCheck, Receipt, TrendingUp,
  AlertTriangle, Shield, Building, Palette
} from 'lucide-react';

const QUICK_LINKS = [
  { href: '/settings/stores', label: '门店', icon: Store },
  { href: '/settings/entities', label: '法人', icon: Building2 },
  { href: '/settings/brands', label: '品牌', icon: Palette },
  { href: '/settings/users', label: '用户', icon: Users },
  { href: '/settings/departments', label: '部门', icon: Building },
  { href: '/settings/services', label: '服务项目', icon: Tag },
  { href: '/settings/card-types', label: '会员卡', icon: CreditCard },
  { href: '/settings/payment-methods', label: '支付方式', icon: CreditCard },
  { href: '/settings/opening-hours', label: '营业时间', icon: Clock },
  { href: '/settings/price-strategy', label: '价格策略', icon: TrendingUp },
  { href: '/settings/discount-tiers', label: '折扣阶梯', icon: Percent },
  { href: '/settings/gst', label: 'GST', icon: ShieldCheck },
  { href: '/settings/cpf', label: 'CPF', icon: Receipt },
  { href: '/settings/payroll', label: '薪资周期', icon: Layers },
  { href: '/settings/staff-costs', label: '员工成本', icon: TrendingUp },
  { href: '/settings/thresholds', label: '财务阈值', icon: AlertTriangle },
  { href: '/settings/cost-guard', label: '成本护栏', icon: Shield }
];

export default async function SettingsIndexPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });

  return (
    <div className="space-y-6">
      <p className="text-sm text-foreground-soft">{t('indexHint')}</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {QUICK_LINKS.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href}>
            <Card className="h-full rounded-lg border border-border shadow-sm transition-shadow hover:shadow-md">
              <CardContent className="flex flex-col items-center gap-2 p-4 text-center">
                <Icon className="size-6 text-primary" aria-hidden />
                <CardTitle className="text-sm font-medium">{label}</CardTitle>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
