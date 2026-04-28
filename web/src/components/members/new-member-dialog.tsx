'use client';

import * as React from 'react';
import useSWR from 'swr';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { ApiError, apiFetch } from '@/lib/api/client';

interface StoreOption {
  id: string;
  display_name?: string | null;
  name?: string | null;
}

interface StoresResponse {
  ok: true;
  stores: StoreOption[];
}

interface CustomerCreateResponse {
  ok: true;
  customer: { id: string; display_name: string };
}

export function NewMemberDialog({ onCreated }: { onCreated?: () => void }) {
  const t = useTranslations('members');
  const tDlg = useTranslations('members.newDialog');
  const tCommon = useTranslations('common');
  const [open, setOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [name, setName] = React.useState('');
  const [mobile, setMobile] = React.useState('');
  const [gender, setGender] = React.useState<'F' | 'M' | 'other'>('F');
  const [birthday, setBirthday] = React.useState('');
  const [storeId, setStoreId] = React.useState('');
  const [tagText, setTagText] = React.useState('');
  const [note, setNote] = React.useState('');
  const storesQuery = useSWR<StoresResponse>(
    open ? '/api/settings/stores' : null,
    () => apiFetch<StoresResponse>('/api/settings/stores')
  );
  const stores = storesQuery.data?.stores ?? [];

  React.useEffect(() => {
    if (open && stores.length > 0 && !storeId) {
      setStoreId(stores[0]!.id);
    }
  }, [open, storeId, stores]);

  const reset = () => {
    setName('');
    setMobile('');
    setGender('F');
    setBirthday('');
    setStoreId(stores[0]?.id ?? '');
    setTagText('');
    setNote('');
  };

  const canSubmit = name.trim().length > 0 && mobile.replace(/\D/g, '').length >= 4;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const notes = [tagText.trim() ? `Tags: ${tagText.trim()}` : null, note.trim() || null]
        .filter(Boolean)
        .join('\n');
      await apiFetch<CustomerCreateResponse>('/api/customers', {
        method: 'POST',
        body: JSON.stringify({
          display_name: name.trim(),
          phone_e164: mobile.trim(),
          gender,
          birthday: birthday || undefined,
          home_store_id: storeId || undefined,
          source: 'manual',
          notes: notes || undefined
        })
      });
      toast.success(tDlg('success', { name }));
      setOpen(false);
      reset();
      onCreated?.();
    } catch (error) {
      const message = error instanceof ApiError ? error.message : tDlg('error');
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="gap-2">
          <UserPlus className="size-4" />
          <span>{t('new')}</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tDlg('title')}</DialogTitle>
          <DialogDescription>{tDlg('description')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="new-name">{tDlg('name')}</Label>
              <Input
                id="new-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                autoFocus
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-mobile">{tDlg('mobile')}</Label>
              <Input
                id="new-mobile"
                type="tel"
                inputMode="tel"
                placeholder={tDlg('mobilePlaceholder')}
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label>{tDlg('gender')}</Label>
              <Select value={gender} onValueChange={(v) => setGender(v as typeof gender)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="F">{t('genderF')}</SelectItem>
                  <SelectItem value="M">{t('genderM')}</SelectItem>
                  <SelectItem value="other">{t('genderOther')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-bday">{tDlg('birthday')}</Label>
              <Input
                id="new-bday"
                type="date"
                value={birthday}
                onChange={(e) => setBirthday(e.target.value)}
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>{tDlg('store')}</Label>
              <Select value={storeId} onValueChange={setStoreId}>
                <SelectTrigger disabled={storesQuery.isLoading || stores.length === 0}>
                  <SelectValue placeholder={storesQuery.isLoading ? tCommon('loading') : tDlg('store')} />
                </SelectTrigger>
                <SelectContent>
                  {stores.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.display_name ?? s.name ?? s.id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="new-tag">{tDlg('tag')}</Label>
              <Input
                id="new-tag"
                placeholder={tDlg('tagPlaceholder')}
                value={tagText}
                onChange={(e) => setTagText(e.target.value)}
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="new-note">{tDlg('note')}</Label>
              <Textarea
                id="new-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {tCommon('cancel')}
            </Button>
            <Button type="submit" disabled={!canSubmit || submitting}>
              {submitting ? tCommon('loading') : tDlg('submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
