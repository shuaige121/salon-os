'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import QRCode from 'qrcode';
import { ScanLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { createAttendanceQrTicket } from '@/lib/api/attendance';
import { resolveNativePosTerminal } from '@/lib/native-pos';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';

/**
 * Staff clock-in QR dialog — ATTENDANCE-DESIGN.md §10.1.
 *
 * - 300×300 QR, centered · dial clock above · helper line below · "关闭"
 * - `setInterval` rotates the short-lived server ticket every 45s
 * - Each rotation fades in via a keyframed opacity transition for softness
 */
const ROTATE_MS = 45_000;

export function ClockQrDialog({
  open,
  onOpenChange,
  storeName = 'Current store',
  storeId,
  posId = 'pos_a'
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  storeName?: string;
  storeId?: string | null;
  posId?: string;
}) {
  const locale = useLocale();
  const t = useTranslations('cashier.clockQr');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [payload, setPayload] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  // Only mint and rotate short-lived QR tickets while the dialog is open.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const refresh = async () => {
      try {
        setError(null);
        const nativeTerminal = await resolveNativePosTerminal(storeId);
        const ticket = await createAttendanceQrTicket({
          ...(storeId ? { store_id: storeId } : {}),
          pos_id: nativeTerminal?.terminalId ?? posId,
          ...(nativeTerminal
            ? {
                terminal_id: nativeTerminal.terminalId,
                terminal_secret: nativeTerminal.terminalSecret,
                native_snapshot: nativeTerminal.snapshot
              }
            : {}),
          locale,
          ttl_seconds: 60
        });
        if (!cancelled) setPayload(ticket.qr_payload);
      } catch (e) {
        if (!cancelled) setError((e as Error)?.message ?? 'ticket_error');
      }
    };
    refresh().catch(() => undefined);
    const rotateId = setInterval(() => refresh().catch(() => undefined), ROTATE_MS);
    const clockId = setInterval(() => setNow(new Date()), 1_000);
    return () => {
      cancelled = true;
      clearInterval(rotateId);
      clearInterval(clockId);
    };
  }, [open, storeId, posId, locale]);

  // Re-render QR on payload change.
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas || !payload) return;
    QRCode.toCanvas(canvas, payload, {
      width: 300,
      margin: 1,
      color: {
        // Cinnamon dots on cream — design token friendly
        dark: '#2A2724',
        light: '#FAF9F5'
      },
      errorCorrectionLevel: 'M'
    }).catch(() => {
      /* silent; dev environment */
    });
  }, [payload, open]);

  const timeLabel = useMemo(() => {
    return now.toLocaleTimeString('en-SG', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      timeZone: 'Asia/Singapore'
    });
  }, [now]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{storeName}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-4">
          <p className="font-display text-5xl italic tabular-nums text-foreground">
            {timeLabel}
          </p>

          <div
            className="rounded-xl border border-border bg-surface-elev p-4 shadow-sm transition-opacity duration-500"
            aria-label={t('qrAlt')}
          >
            <canvas ref={canvasRef} width={300} height={300} className="h-[300px] w-[300px]" />
          </div>

          <p className="flex items-center gap-2 text-sm text-foreground-soft">
            <ScanLine className="size-4 text-primary" aria-hidden /> {t('helper')}
          </p>
          {error ? (
            <p className="text-xs text-[var(--color-danger)]">{t('error')}</p>
          ) : null}
          <p className="text-xs tabular-nums text-muted-foreground">
            {t('rotate', { seconds: ROTATE_MS / 1000 })}
          </p>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
