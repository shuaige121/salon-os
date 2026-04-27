'use client';

import { useState } from 'react';
import { Clock, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { WeeklyHours, DayOfWeek } from '@/lib/fixtures/settings';

const DAY_LABELS: Record<DayOfWeek, string> = {
  mon: '周一',
  tue: '周二',
  wed: '周三',
  thu: '周四',
  fri: '周五',
  sat: '周六',
  sun: '周日'
};

const DAYS: DayOfWeek[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

interface Props {
  defaultHours: WeeklyHours;
}

export function OpeningHoursClient({ defaultHours }: Props) {
  const [hours, setHours] = useState<WeeklyHours>({ ...defaultHours });
  const [saved, setSaved] = useState(false);

  const update = (day: DayOfWeek, field: 'from' | 'to' | 'open', value: string | boolean) => {
    setHours((prev) => ({
      ...prev,
      [day]: { ...prev[day], [field]: value }
    }));
    setSaved(false);
  };

  const save = () => setSaved(true);

  return (
    <div className="space-y-4">
      <div className="grid gap-2">
        {DAYS.map((day) => {
          const d = hours[day];
          return (
            <Card key={day} className="rounded-lg border shadow-sm">
              <CardContent className="flex flex-wrap items-center gap-4 p-3">
                <div className="flex w-16 items-center gap-2">
                  <input
                    type="checkbox"
                    id={`open-${day}`}
                    checked={d.open}
                    onChange={(e) => update(day, 'open', e.target.checked)}
                    className="size-4 accent-primary"
                  />
                  <Label htmlFor={`open-${day}`} className="text-sm font-medium">
                    {DAY_LABELS[day]}
                  </Label>
                </div>
                {d.open ? (
                  <div className="flex items-center gap-2">
                    <Input
                      type="time"
                      value={d.from}
                      onChange={(e) => update(day, 'from', e.target.value)}
                      className="h-8 w-28 rounded-sm text-sm"
                    />
                    <span className="text-foreground-soft">–</span>
                    <Input
                      type="time"
                      value={d.to}
                      onChange={(e) => update(day, 'to', e.target.value)}
                      className="h-8 w-28 rounded-sm text-sm"
                    />
                  </div>
                ) : (
                  <span className="text-sm text-muted-foreground">休息</span>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
      <Button onClick={save} className="gap-2">
        <Save className="size-4" />
        {saved ? '已保存' : '保存营业时间'}
      </Button>
    </div>
  );
}
