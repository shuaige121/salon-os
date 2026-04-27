'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Send, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { formatDateTime } from '@/lib/format';
import { can } from '@/lib/permissions';
import type { WaConversation, WaMessage, MsgDirection } from '@/lib/fixtures/wa';
import type { Role } from '@salon-os/shared';

function canSendMessage(role: Role, conv: WaConversation): boolean {
  // Staff can only reply to conversations for members they've served
  // In fixture mock: staff can reply to all their store's convos; manager/boss full access
  // C8-C: `wa.reply_always` grants unconditional reply to boss/finance/manager.
  // Staff/customer fall through to the "conversation must be open" rule.
  if (can(role, 'wa.reply_always')) return true;
  return conv.status === 'open';
}

interface MessageThreadProps {
  conversation: WaConversation;
  messages: WaMessage[];
  role: Role;
  locale: string;
  onSend: (body: string) => void;
}

export function MessageThread({
  conversation,
  messages,
  role,
  locale,
  onSend
}: MessageThreadProps) {
  const t = useTranslations('wa.chat');
  const [draft, setDraft] = React.useState('');
  const bottomRef = React.useRef<HTMLDivElement>(null);
  const mayReply = canSendMessage(role, conversation);

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSend(trimmed);
    setDraft('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border/50 px-4 py-3">
        <div className="min-w-0">
          <p className="font-medium leading-snug">{conversation.memberName}</p>
          <p className="font-mono text-xs text-muted-foreground tabular-nums">
            {conversation.maskedMobile}
          </p>
        </div>
        <Badge variant={conversation.status === 'open' ? 'success' : 'outline'} className="text-[10px]">
          {t(`status.${conversation.status}`)}
        </Badge>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((msg) => (
          <MessageBubble key={msg.id} msg={msg} locale={locale} />
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t border-border/50 p-3">
        {!mayReply ? (
          <div className="flex items-center gap-2 rounded-md bg-surface/60 px-3 py-2 text-xs text-muted-foreground">
            <Lock className="size-3.5" aria-hidden />
            {t('replyLocked')}
          </div>
        ) : (
          <div className="flex items-end gap-2">
            <Textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t('placeholder')}
              rows={2}
              className="resize-none text-sm"
            />
            <Button
              size="icon"
              disabled={!draft.trim()}
              onClick={handleSend}
              className="size-9 shrink-0 bg-primary text-primary-foreground hover:bg-primary/90 active:scale-[0.98]"
            >
              <Send className="size-4" />
              <span className="sr-only">{t('send')}</span>
            </Button>
          </div>
        )}
        <p className="mt-1.5 text-[10px] text-muted-foreground">
          {t('phoneHidden')}
        </p>
      </div>
    </div>
  );
}

function MessageBubble({ msg, locale }: { msg: WaMessage; locale: string }) {
  const isOut: boolean = (msg.direction as MsgDirection) === 'out';
  return (
    <div className={cn('flex', isOut ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[80%] space-y-1 rounded-xl px-3 py-2',
          isOut
            ? 'rounded-br-sm bg-primary/10 text-foreground'
            : 'rounded-bl-sm bg-surface-elev'
        )}
      >
        {isOut && msg.senderName && (
          <p className="text-[10px] font-medium text-primary">{msg.senderName}</p>
        )}
        <p className="whitespace-pre-wrap text-sm">{msg.body}</p>
        <p className="text-[10px] text-muted-foreground tabular-nums">
          {formatDateTime(msg.ts, locale)}
        </p>
      </div>
    </div>
  );
}
