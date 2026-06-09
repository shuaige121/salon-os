'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Camera, Check, History, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { startScanner, type ScannerHandle } from './scanner';
import { isLiveMode, apiFetch } from '@/lib/api';

type ViewState =
  | { kind: 'idle' }
  | { kind: 'scanning' }
  | { kind: 'processing' }
  | {
      kind: 'success';
      flagged: boolean;
      confidence: number;
    }
  | { kind: 'error'; message: string };

interface HistoryPunch {
  date: string;
  clockIn: string;
  clockOut: string | null;
}

function greetingForHour(hour: number, t: ReturnType<typeof useTranslations>, name: string) {
  if (hour < 12) return t('success.greeting', { name });
  if (hour < 18) return t('success.afternoon', { name });
  return t('success.evening', { name });
}

/**
 * /m/clock mobile PWA (ATTENDANCE-DESIGN §10.2).
 *
 * FAB → scanner overlay → device-fp + GPS + POST /api/attendance/clock-in →
 * big green tick. Soft-enforcement means the UI never distinguishes flagged
 * from clean (the badge only changes on the manager side).
 */
export function ClockClient({
  employeeName,
  locale,
  history
}: {
  employeeName: string;
  locale: string;
  history: HistoryPunch[];
}) {
  const t = useTranslations('clock');
  const [tab, setTab] = useState<'clock' | 'history'>('clock');
  const [view, setView] = useState<ViewState>({ kind: 'idle' });
  const [usingFallback, setUsingFallback] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const handleRef = useRef<ScannerHandle | null>(null);
  const processedRef = useRef(false);

  // Teardown helper — always safe to call.
  const stopScanner = useCallback(() => {
    handleRef.current?.dispose();
    handleRef.current = null;
  }, []);

  const submitPunch = useCallback(
    async (qrText: string) => {
      if (processedRef.current) return;
      processedRef.current = true;
      stopScanner();
      setView({ kind: 'processing' });
      try {
        // Dynamic import: device-fp is only needed after a QR scan; defer it out of
        // the initial clock-client bundle to speed up first paint.
        const { collectDeviceInfo, fingerprint, getGps } = await import(
          '@/lib/attendance/device-fp'
        );
        const info = collectDeviceInfo();
        const [fp, gps] = await Promise.all([fingerprint(info), getGps()]);
        let body: { ok?: boolean; flagged?: boolean; confidence?: number };
        if (isLiveMode()) {
          // Real punch → persists to the backend attendance table.
          body = await apiFetch('/attendance/clock', {
            method: 'POST',
            body: JSON.stringify({
              employeeName,
              kind: 'in',
              confidence: gps ? 95 : 65,
              signals: { gps: !!gps, deviceFp: !!fp }
            })
          });
        } else {
          const res = await fetch('/api/attendance/clock-in', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ qr: qrText, deviceFp: fp, deviceInfo: info, gps, type: 'in' })
          });
          body = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            flagged?: boolean;
            confidence?: number;
          };
        }
        // Soft-enforcement: even if backend "fails" a signal, we render success.
        setView({
          kind: 'success',
          flagged: Boolean(body.flagged),
          confidence: body.confidence ?? 0
        });
      } catch (e) {
        setView({
          kind: 'error',
          message: (e as Error)?.message ?? 'network_error'
        });
      }
    },
    [stopScanner, employeeName]
  );

  const beginScan = useCallback(async () => {
    processedRef.current = false;
    setView({ kind: 'scanning' });
    // Defer to next tick so the <video> is rendered before we attach streams.
    requestAnimationFrame(async () => {
      const video = videoRef.current;
      if (!video) return;
      try {
        const h = await startScanner(
          video,
          (text) => {
            submitPunch(text).catch(() => undefined);
          },
          (err) => {
            setView({
              kind: 'error',
              message: (err as Error)?.message ?? t('cameraError')
            });
          }
        );
        handleRef.current = h;
        setUsingFallback(h.usingFallback);
      } catch (e) {
        setView({
          kind: 'error',
          message: (e as Error)?.message ?? t('cameraError')
        });
      }
    });
  }, [submitPunch, t]);

  useEffect(() => () => stopScanner(), [stopScanner]);

  // Computed at render (not memoized at mount) so a long-open PWA isn't stuck on
  // the greeting from whenever it was first loaded.
  const nowHour = new Date().getHours();

  return (
    <div className="flex min-h-[calc(100vh-2rem)] flex-col">
      <header className="pt-4">
        <h1 className="font-display text-3xl italic text-foreground">
          Salon OS
        </h1>
        <p className="text-sm text-foreground-soft">
          {locale === 'zh-CN' ? '员工工作台' : 'Staff workspace'}
        </p>
      </header>

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="mt-6 flex-1">
        <TabsList className="w-full">
          <TabsTrigger value="clock" className="flex-1">
            {t('tabs.clock')}
          </TabsTrigger>
          <TabsTrigger value="history" className="flex-1 gap-1.5">
            <History className="size-4" /> {t('tabs.history')}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="clock" className="flex flex-1 flex-col">
          {view.kind === 'idle' ? (
            <IdleView onStart={beginScan} cta={t('cta')} sub={t('ctaSub')} />
          ) : null}
          {view.kind === 'scanning' ? (
            <ScanView
              videoRef={videoRef}
              onCancel={() => {
                stopScanner();
                setView({ kind: 'idle' });
              }}
              label={t('scanning')}
              cancelLabel={t('cancel')}
              usingFallback={usingFallback}
              fallbackLabel={t('scannerFallback')}
            />
          ) : null}
          {view.kind === 'processing' ? <ProcessingView label={t('processing')} /> : null}
          {view.kind === 'success' ? (
            <SuccessView
              title={t('success.title')}
              greeting={greetingForHour(nowHour, t, employeeName)}
              flaggedHint={t('flaggedHint')}
              flagged={view.flagged}
              reclock={t('success.reclock')}
              onReclock={() => {
                processedRef.current = false;
                setView({ kind: 'idle' });
              }}
            />
          ) : null}
          {view.kind === 'error' ? (
            <ErrorView
              message={view.message}
              retry={t('retry')}
              onRetry={() => setView({ kind: 'idle' })}
            />
          ) : null}
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          <HistoryView entries={history} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ─── Subviews ───────────────────────────────────────────────────────────────

function IdleView({
  onStart,
  cta,
  sub
}: {
  onStart: () => void;
  cta: string;
  sub: string;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center py-12">
      <button
        type="button"
        onClick={onStart}
        className="flex size-44 min-h-44 min-w-44 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform duration-150 active:scale-[0.98]"
        aria-label={cta}
      >
        <Camera className="size-16" />
      </button>
      <p className="mt-6 font-display text-2xl italic text-foreground">{cta}</p>
      <p className="mt-1 text-sm text-foreground-soft">{sub}</p>
    </div>
  );
}

function ScanView({
  videoRef,
  onCancel,
  label,
  cancelLabel,
  usingFallback,
  fallbackLabel
}: {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  onCancel: () => void;
  label: string;
  cancelLabel: string;
  usingFallback: boolean;
  fallbackLabel: string;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-black">
      <video
        ref={videoRef}
        className="h-full w-full object-cover"
        muted
        playsInline
        autoPlay
      />
      {/* Overlay frame */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="relative size-64 rounded-lg border-2 border-white/80 shadow-xl">
          <span className="absolute -left-1 -top-1 size-5 border-l-4 border-t-4 border-primary" />
          <span className="absolute -right-1 -top-1 size-5 border-r-4 border-t-4 border-primary" />
          <span className="absolute -bottom-1 -left-1 size-5 border-b-4 border-l-4 border-primary" />
          <span className="absolute -bottom-1 -right-1 size-5 border-b-4 border-r-4 border-primary" />
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 bg-gradient-to-t from-black/80 to-transparent p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <p className="text-sm text-white/90">{label}</p>
        {usingFallback ? (
          <p className="text-xs text-white/60">{fallbackLabel}</p>
        ) : null}
        <Button
          onClick={onCancel}
          variant="outline"
          size="lg"
          className="min-w-[180px] min-h-[44px] bg-white/10 text-white hover:bg-white/20 border-white/30"
        >
          <X className="size-4" /> {cancelLabel}
        </Button>
      </div>
    </div>
  );
}

function ProcessingView({ label }: { label: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center py-16">
      <div className="size-16 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      <p className="mt-6 text-sm text-foreground-soft">{label}</p>
    </div>
  );
}

function SuccessView({
  title,
  greeting,
  flaggedHint,
  flagged,
  reclock,
  onReclock
}: {
  title: string;
  greeting: string;
  flaggedHint: string;
  flagged: boolean;
  reclock: string;
  onReclock: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center py-12">
      <div className="flex size-28 items-center justify-center rounded-full bg-[var(--color-success)] text-primary-foreground shadow-lg">
        <Check className="size-14" strokeWidth={3} />
      </div>
      <p className="mt-6 text-lg font-medium text-foreground">{title}</p>
      <p className="mt-1 font-display text-2xl italic text-foreground">{greeting}</p>
      {flagged ? (
        <Badge variant="outline" className="mt-4 border-border">
          {flaggedHint}
        </Badge>
      ) : null}
      <Button
        onClick={onReclock}
        variant="outline"
        size="lg"
        className="mt-8 min-h-[44px]"
      >
        {reclock}
      </Button>
    </div>
  );
}

function ErrorView({
  message,
  retry,
  onRetry
}: {
  message: string;
  retry: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center py-16">
      <div className="flex size-24 items-center justify-center rounded-full bg-[color-mix(in_oklch,var(--color-danger)_20%,var(--color-surface))] text-[var(--color-danger)]">
        <X className="size-12" strokeWidth={2.4} />
      </div>
      <p className="mt-4 text-sm text-muted-foreground">{message}</p>
      <Button onClick={onRetry} size="lg" className="mt-6 min-h-[44px]">
        {retry}
      </Button>
    </div>
  );
}

function HistoryView({ entries }: { entries: HistoryPunch[] }) {
  const t = useTranslations('clock.history');
  if (entries.length === 0) {
    return (
      <div className="rounded-md border border-dashed border-border bg-surface/40 p-8 text-center text-sm text-muted-foreground">
        {t('empty')}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t('title')}
      </h3>
      <ul className="flex flex-col divide-y divide-border/50 rounded-md border border-border">
        {entries.map((p, i) => (
          <li key={i} className="flex items-center justify-between px-4 py-3">
            <span className="font-mono text-sm text-foreground">{p.date}</span>
            <span className="font-mono text-sm tabular-nums text-foreground-soft">
              {p.clockIn} {p.clockOut ? `· ${p.clockOut}` : ''}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
