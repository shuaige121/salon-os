'use client';

/**
 * Financial Thresholds settings — C6 §thresholds (finance+).
 *
 * Reads from / writes to `getThresholds()` + `updateThresholds()` which
 * persist to localStorage. Values survive page refresh (hydrateThresholds
 * is called on mount).
 */

import { useEffect, useState } from 'react';
import { AlertTriangle, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RoleSwitcher } from '@/components/settings/role-switcher';
import { ForbiddenPage } from '@/components/settings/forbidden-page';
import { useSession } from '@/hooks/use-session';
import { can } from '@/lib/permissions';
import {
  getThresholds,
  updateThresholds,
  hydrateThresholds,
  type ThresholdsState
} from '@/lib/fixtures/settings';

function centsToStr(c: number): string {
  return (c / 100).toFixed(0);
}

function strToCents(s: string): number {
  return Math.round(parseFloat(s.replace(/,/g, '')) * 100) || 0;
}

interface FieldDef {
  key: keyof ThresholdsState;
  label: string;
  hint: string;
}

const FIELDS: FieldDef[] = [
  {
    key: 'bank_slip_threshold_cents',
    label: '拍照 bank slip 阈值',
    hint: '单笔交易 ≥ 此金额需上传银行转账截图'
  },
  {
    key: 'auto_sign_threshold_cents',
    label: '自动签 (Walk-in) 阈值',
    hint: '散客小单 ≤ 此金额允许员工单签，省去店长审批'
  },
  {
    key: 'customer_sign_threshold_cents',
    label: '客户签名 (卖卡) 阈值',
    hint: '购卡金额 ≥ 此金额需要客户 Face ID 三签'
  },
  {
    key: 'budget_alert_threshold_cents',
    label: 'Budget Alert 阈值',
    hint: '成本护栏触发金额（配合 /settings/cost-guard）'
  }
];

export function ThresholdsClient() {
  // C8-A3: role comes from `useSession()` (real /auth/me) instead of mock.
  // Fallback to 'boss' during initial `isLoading` matches the pre-C8 demo
  // behavior; the real role refines the RBAC branch once /auth/me resolves.
  const { session } = useSession();
  const role = session?.role ?? 'boss';
  const [values, setValues] = useState<ThresholdsState>({
    bank_slip_threshold_cents: 100_000,
    auto_sign_threshold_cents: 5_000,
    customer_sign_threshold_cents: 50_000,
    budget_alert_threshold_cents: 2_000
  });
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    hydrateThresholds();
    const t = getThresholds();
    setValues(t);
  }, []);

  const allowed = can(role as Parameters<typeof can>[0], 'settings.thresholds');

  const handleSave = () => {
    updateThresholds(values);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="space-y-4">
      <RoleSwitcher />

      {!allowed ? (
        <ForbiddenPage
          requiredRoles={['boss', 'finance']}
          currentRole={role as Parameters<typeof ForbiddenPage>[0]['currentRole']}
        />
      ) : (
        <div className="space-y-4">
          {FIELDS.map(({ key, label, hint }) => (
            <Card key={key} className="rounded-lg border shadow-sm">
              <CardContent className="p-4 space-y-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="size-4 text-warn" aria-hidden />
                  <Label htmlFor={key} className="font-medium">{label}</Label>
                </div>
                <p className="text-xs text-foreground-soft">{hint}</p>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-foreground-soft">$</span>
                  <Input
                    id={key}
                    type="number"
                    min={0}
                    value={centsToStr(values[key])}
                    onChange={(e) => {
                      setValues((v) => ({ ...v, [key]: strToCents(e.target.value) }));
                      setSaved(false);
                    }}
                    className="w-36 rounded-sm tabular-nums text-sm"
                  />
                  <span className="text-xs text-muted-foreground">SGD</span>
                </div>
              </CardContent>
            </Card>
          ))}

          <Button onClick={handleSave} size="sm" className="gap-2">
            <Save className="size-4" />
            {saved ? '✓ 已保存' : '保存所有阈值'}
          </Button>
          {saved && (
            <p className="text-xs text-success">已写入 localStorage · 刷新后保留</p>
          )}
        </div>
      )}
    </div>
  );
}
