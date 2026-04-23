'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { MessageSquare } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { avatarTone, initials, formatDateTime } from '@/lib/format';
import type { WaConversation, ConvoStatus } from '@/lib/fixtures/wa';

const STATUS_TONE: Record<ConvoStatus, string> = {
  open: 'text-success',
  resolved: 'text-muted-foreground',
  bot: 'text-info'
};

interface ConversationListProps {
  conversations: WaConversation[];
  selectedId?: string;
  onSelect: (conv: WaConversation) => void;
  locale: string;
}

export function ConversationList({
  conversations,
  selectedId,
  onSelect,
  locale
}: ConversationListProps) {
  const t = useTranslations('wa.conversations');

  if (conversations.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-12 text-center text-sm text-muted-foreground">
        <MessageSquare className="size-8 text-muted-foreground/40" aria-hidden />
        <p>{t('empty')}</p>
      </div>
    );
  }

  return (
    <ol className="divide-y divide-border/50">
      {conversations.map((conv) => (
        <li key={conv.id}>
          <button
            type="button"
            onClick={() => onSelect(conv)}
            className={cn(
              'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface/60',
              selectedId === conv.id && 'bg-surface'
            )}
          >
            <Avatar className="size-10 shrink-0">
              <AvatarFallback className={cn('text-sm', avatarTone(conv.memberId))}>
                {initials(conv.memberName)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-start justify-between gap-2">
                <p className="truncate text-sm font-medium">{conv.memberName}</p>
                <div className="flex shrink-0 items-center gap-1.5">
                  {conv.unreadCount > 0 && (
                    <Badge className="h-4.5 min-w-[18px] rounded-full px-1 py-0 text-[10px] bg-primary text-primary-foreground">
                      {conv.unreadCount}
                    </Badge>
                  )}
                  <span className="whitespace-nowrap font-mono text-[10px] text-muted-foreground tabular-nums">
                    {formatDateTime(conv.lastMsgAt, locale)}
                  </span>
                </div>
              </div>
              <p className="truncate text-xs text-muted-foreground">{conv.lastMsgBody}</p>
              <div className="flex items-center gap-2">
                <span className={cn('text-[10px] font-medium capitalize', STATUS_TONE[conv.status])}>
                  {t(`status.${conv.status}`)}
                </span>
                <span className="text-[10px] text-muted-foreground">
                  · {conv.maskedMobile}
                </span>
              </div>
            </div>
          </button>
        </li>
      ))}
    </ol>
  );
}
