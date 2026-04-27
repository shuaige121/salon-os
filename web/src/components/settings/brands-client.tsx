'use client';

/**
 * Brands settings — C6 §brands.
 * Shows entity list with FB Page ID + WA Business Account ID inline editing.
 * Fields: brand_name · fb_page_id · wa_business_account_id (from S1 §brand fields).
 */

import { useState } from 'react';
import { Facebook, MessageCircle, Edit2, Check, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { EntityRow } from '@/lib/fixtures/settings';

type EditState = {
  brand_name: string;
  fb_page_id: string;
  wa_business_account_id: string;
};

interface Props {
  entities: EntityRow[];
}

export function BrandsClient({ entities: initial }: Props) {
  const [entities, setEntities] = useState(initial);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EditState>({ brand_name: '', fb_page_id: '', wa_business_account_id: '' });

  const startEdit = (e: EntityRow) => {
    setEditingId(e.id);
    setDraft({
      brand_name: e.brand_name,
      fb_page_id: e.fb_page_id ?? '',
      wa_business_account_id: e.wa_business_account_id ?? ''
    });
  };

  const save = (id: string) => {
    setEntities((prev) =>
      prev.map((e) =>
        e.id === id
          ? {
              ...e,
              brand_name: draft.brand_name,
              fb_page_id: draft.fb_page_id || null,
              wa_business_account_id: draft.wa_business_account_id || null
            }
          : e
      )
    );
    setEditingId(null);
  };

  const cancel = () => setEditingId(null);

  return (
    <div className="space-y-3">
      {entities.map((entity) => {
        const isEditing = editingId === entity.id;
        return (
          <Card key={entity.id} className="rounded-lg border shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="font-medium text-foreground">{entity.name}</p>
                  <p className="font-mono text-xs text-muted-foreground">{entity.uen}</p>
                </div>
                {!isEditing && (
                  <Button size="icon" variant="ghost" className="size-7 shrink-0" onClick={() => startEdit(entity)}>
                    <Edit2 className="size-3.5" aria-hidden />
                  </Button>
                )}
              </div>

              {isEditing ? (
                <div className="mt-4 space-y-3">
                  <div className="space-y-1">
                    <Label className="text-xs">品牌名称</Label>
                    <Input
                      value={draft.brand_name}
                      onChange={(e) => setDraft((d) => ({ ...d, brand_name: e.target.value }))}
                      className="h-8 rounded-sm text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs flex items-center gap-1">
                      <Facebook className="size-3.5 text-blue-600" /> Facebook Page ID
                    </Label>
                    <Input
                      placeholder="例: 123456789012345"
                      value={draft.fb_page_id}
                      onChange={(e) => setDraft((d) => ({ ...d, fb_page_id: e.target.value }))}
                      className="h-8 rounded-sm font-mono text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs flex items-center gap-1">
                      <MessageCircle className="size-3.5 text-green-600" /> WA Business Account ID
                    </Label>
                    <Input
                      placeholder="例: 1234567890"
                      value={draft.wa_business_account_id}
                      onChange={(e) => setDraft((d) => ({ ...d, wa_business_account_id: e.target.value }))}
                      className="h-8 rounded-sm font-mono text-sm"
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" className="h-7 gap-1 text-xs" onClick={() => save(entity.id)}>
                      <Check className="size-3.5" /> 保存
                    </Button>
                    <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={cancel}>
                      <X className="size-3.5" /> 取消
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Badge variant="outline" className="gap-1.5 text-xs">
                    <span className="text-muted-foreground">品牌</span>
                    {entity.brand_name}
                  </Badge>
                  {entity.fb_page_id ? (
                    <Badge variant="outline" className="gap-1.5 text-xs">
                      <Facebook className="size-3.5 text-blue-600" />
                      {entity.fb_page_id}
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-xs text-muted-foreground gap-1.5">
                      <Facebook className="size-3.5" /> 未设置
                    </Badge>
                  )}
                  {entity.wa_business_account_id ? (
                    <Badge variant="outline" className="gap-1.5 text-xs">
                      <MessageCircle className="size-3.5 text-green-600" />
                      {entity.wa_business_account_id}
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-xs text-muted-foreground gap-1.5">
                      <MessageCircle className="size-3.5" /> 未设置
                    </Badge>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
