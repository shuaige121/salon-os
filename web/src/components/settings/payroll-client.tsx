'use client';

import { useState } from 'react';
import { Calendar, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface Props {
  cycleDay: number;
}

export function PayrollClient({ cycleDay: initial }: Props) {
  const [day, setDay] = useState(initial);
  const [saved, setSaved] = useState(false);

  const save = () => setSaved(true);

  return (
    <div className="space-y-4 max-w-sm">
      <Card className="rounded-lg border shadow-sm">
        <CardContent className="p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Calendar className="size-5 text-primary" />
            <p className="font-semibold">薪资结算日</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="cycle-day" className="text-sm">
              每月第几日结算（1–28）
            </Label>
            <Input
              id="cycle-day"
              type="number"
              min={1}
              max={28}
              value={day}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (v >= 1 && v <= 28) {
                  setDay(v);
                  setSaved(false);
                }
              }}
              className="w-24 rounded-sm text-sm"
            />
            <p className="text-xs text-foreground-soft">
              当前设置：每月 <span className="font-mono font-medium">{day}</span> 日
            </p>
          </div>
          <Button onClick={save} size="sm" className="gap-2">
            <Save className="size-4" />
            {saved ? '已保存' : '保存'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
