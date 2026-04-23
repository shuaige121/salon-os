'use client';

/**
 * Cost Guard — 只读显示护栏设置。
 * Budget Alert $20 (2,000 cents) 硬编码显示。
 * 编辑入口在 /settings/thresholds。
 */

import { Shield, AlertTriangle, Info } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { formatCents } from '@/lib/money';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';

interface Props {
  budgetAlertCents: number;
}

export function CostGuardClient({ budgetAlertCents }: Props) {
  return (
    <div className="space-y-4">
      <Card className="rounded-lg border border-warn/30 bg-warn/5 shadow-sm">
        <CardContent className="flex items-start gap-4 p-5">
          <Shield className="mt-0.5 size-6 shrink-0 text-warn" aria-hidden />
          <div className="space-y-1">
            <p className="font-semibold text-foreground">Budget Alert 护栏</p>
            <div className="flex items-center gap-2">
              <span className="tabular-nums text-3xl font-bold text-warn">
                {formatCents(budgetAlertCents)}
              </span>
              <Badge variant="outline" className="text-xs text-warn border-warn/50">
                只读
              </Badge>
            </div>
            <p className="text-sm text-foreground-soft">
              当月员工成本变动超过此阈值时触发系统预警通知。
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3 rounded-lg border border-border bg-accent/30 p-4">
        <div className="flex items-start gap-2">
          <Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden />
          <p className="text-sm font-medium text-foreground">护栏规则说明</p>
        </div>
        <ul className="ml-6 space-y-2 text-sm text-foreground-soft list-disc">
          <li>
            <span className="font-medium">Budget Alert</span>：月度员工成本相对上月变化 ≥{' '}
            <span className="font-mono">{formatCents(budgetAlertCents)}</span> 时，
            推送通知给 boss / finance。
          </li>
          <li>
            <span className="font-medium">FWL 配额</span>：超出 S Pass Tier 1 配额时，Levy
            自动升为 $650/月（MOM 规定，不可绕过）。
          </li>
          <li>
            <span className="font-medium">CPF 封顶</span>：
            OW 每月 $6,800 · AW 每年 $102,000。超出部分不计 CPF。
          </li>
          <li>
            <span className="font-medium">SDL 兜底</span>：
            月 SDL 最低 $2，低工资员工不低于此值。
          </li>
        </ul>
        <div className="flex items-start gap-2 mt-3">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
          <p className="text-xs text-muted-foreground">
            以上数值只读。如需调整 Budget Alert 阈值，请前往{' '}
            <Link href="/settings/thresholds" className="underline text-primary">
              财务阈值
            </Link>
            {' '}页面。
          </p>
        </div>
      </div>

      <Button asChild variant="outline" size="sm">
        <Link href="/settings/thresholds">前往财务阈值设置</Link>
      </Button>
    </div>
  );
}
