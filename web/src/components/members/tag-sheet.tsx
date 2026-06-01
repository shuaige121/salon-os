'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Tags } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger
} from '@/components/ui/sheet';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { TAG_TREE } from '@/lib/fixtures/members';

export function TagSheet({
  initial,
  locale,
  onCommit,
  trigger
}: {
  initial: string[];
  locale: string;
  onCommit: (tags: string[]) => void;
  trigger?: React.ReactNode;
}) {
  const t = useTranslations('members');
  const tSheet = useTranslations('members.tagSheet');
  const tCommon = useTranslations('common');
  const [open, setOpen] = React.useState(false);
  const [selected, setSelected] = React.useState<Set<string>>(new Set(initial));

  React.useEffect(() => {
    if (open) setSelected(new Set(initial));
  }, [open, initial]);

  const toggle = (tag: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(tag)) next.delete(tag);
      else next.add(tag);
      return next;
    });
  };

  const save = () => {
    // No customer-tags column/endpoint exists in the backend yet. Reflect the
    // selection in the in-memory view (`onCommit`) so the UI stays consistent
    // for this session, but tell the operator it is not persisted rather than
    // faking a successful save (audit P0-6: "别用假数据填 / 别静默假成功").
    onCommit(Array.from(selected));
    toast.warning(t('noTagsBackend'));
    setOpen(false);
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        {trigger ?? (
          <Button variant="outline" className="gap-2">
            <Tags className="size-4" />
            {t('editTags')}
          </Button>
        )}
      </SheetTrigger>
      <SheetContent side="right" className="flex w-full max-w-md flex-col">
        <SheetHeader>
          <SheetTitle>{tSheet('title')}</SheetTitle>
          <SheetDescription>{tSheet('description')}</SheetDescription>
        </SheetHeader>
        <div className="flex-1 min-h-0">
          <ScrollArea className="h-full pr-3">
            <div className="space-y-6 py-4">
              {TAG_TREE.map((group) => (
                <section key={group.label} className="space-y-2">
                  <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {locale === 'zh-CN' ? group.label : group.labelEn}
                  </h4>
                  <ul className="flex flex-wrap gap-2">
                    {group.tags.map((tag) => {
                      const active = selected.has(tag);
                      return (
                        <li key={tag}>
                          <label
                            className={
                              'inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors ' +
                              (active
                                ? 'border-primary bg-primary/10 text-primary'
                                : 'border-border bg-surface/40 text-foreground-soft hover:border-border-strong')
                            }
                          >
                            <Checkbox
                              checked={active}
                              onCheckedChange={() => toggle(tag)}
                              className="size-3.5"
                            />
                            <span>{tag}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          </ScrollArea>
        </div>
        <SheetFooter className="mt-4 flex-row items-center justify-between gap-2 border-t border-border pt-4">
          <Badge variant="outline" className="tabular-nums">
            {tSheet('selected', { n: selected.size })}
          </Badge>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              {tCommon('cancel')}
            </Button>
            <Button onClick={save}>{tSheet('save')}</Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
