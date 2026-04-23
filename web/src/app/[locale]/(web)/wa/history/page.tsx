'use client';

import * as React from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { ConversationList } from '@/components/wa/conversation-list';
import { MessageThread } from '@/components/wa/message-thread';
import {
  MOCK_WA_CONVERSATIONS,
  type WaConversation,
  type WaMessage,
  type ConvoStatus
} from '@/lib/fixtures/wa';
import { useRole } from '@/components/members/use-role';
import { cn } from '@/lib/utils';

const STATUS_FILTERS: Array<{ value: 'all' | ConvoStatus; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'open', label: '进行中' },
  { value: 'resolved', label: '已解决' },
  { value: 'bot', label: 'Bot' }
];

export default function WaHistoryPage() {
  const t = useTranslations('wa.conversations');
  const locale = useLocale();
  const role = useRole();

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | ConvoStatus>('all');
  const [selected, setSelected] = React.useState<WaConversation | null>(null);
  const [threadMessages, setThreadMessages] = React.useState<WaMessage[]>([]);

  React.useEffect(() => {
    if (selected?.messages) {
      setThreadMessages(selected.messages);
    }
  }, [selected]);

  const filtered = React.useMemo(() => {
    return MOCK_WA_CONVERSATIONS.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        if (
          !c.memberName.toLowerCase().includes(q) &&
          !c.maskedMobile.includes(q)
        )
          return false;
      }
      return true;
    });
  }, [search, statusFilter]);

  const totalUnread = MOCK_WA_CONVERSATIONS.reduce((s, c) => s + c.unreadCount, 0);

  const handleSend = (body: string) => {
    if (!selected) return;
    const newMsg: WaMessage = {
      id: `msg_new_${Date.now()}`,
      conversationId: selected.id,
      direction: 'out',
      body,
      status: 'sent',
      senderName: '当前用户',
      ts: new Date().toISOString()
    };
    setThreadMessages((prev) => [...prev, newMsg]);
  };

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col lg:flex-row">
      {/* Left pane — conversation list */}
      <div
        className={cn(
          'flex flex-col border-r border-border/50',
          selected ? 'hidden lg:flex lg:w-80 xl:w-96' : 'flex-1 lg:flex lg:w-80 xl:w-96'
        )}
      >
        {/* Pane header */}
        <div className="space-y-3 px-4 pb-3 pt-4">
          <div className="flex items-center justify-between">
            <h1 className="font-display text-2xl italic text-foreground">
              {t('title')}
            </h1>
            {totalUnread > 0 && (
              <Badge className="bg-primary text-primary-foreground">
                {totalUnread}
              </Badge>
            )}
          </div>
          {/* Search */}
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              className="pl-9 text-sm"
              placeholder={t('search')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
          {/* Status chips */}
          <div className="flex flex-wrap gap-1.5">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setStatusFilter(f.value)}
                className={cn(
                  'rounded-full border px-2.5 py-0.5 text-xs transition-colors',
                  statusFilter === f.value
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border text-foreground-soft hover:border-border-strong'
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <Separator />
        <div className="flex-1 overflow-y-auto">
          <ConversationList
            conversations={filtered}
            selectedId={selected?.id}
            onSelect={(c) => setSelected(c)}
            locale={locale}
          />
        </div>
      </div>

      {/* Right pane — message thread */}
      {selected ? (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Mobile back button */}
          <div className="flex items-center gap-2 border-b border-border/50 px-4 py-2 lg:hidden">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelected(null)}
              className="gap-1.5 text-xs"
            >
              ← {t('back')}
            </Button>
          </div>
          <div className="flex-1 overflow-hidden">
            <MessageThread
              conversation={selected}
              messages={threadMessages}
              role={role}
              locale={locale}
              onSend={handleSend}
            />
          </div>
        </div>
      ) : (
        <div className="hidden flex-1 items-center justify-center lg:flex">
          <Card className="max-w-xs text-center">
            <CardContent className="py-12 text-muted-foreground">
              <p className="text-sm">{t('selectHint')}</p>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
