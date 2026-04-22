'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import QRCode from 'qrcode';
import { ScanLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
 * - `setInterval` rotates the payload every 10s (real signing in C8)
 * - Each rotation fades in via a keyframed opacity transition for softness
 *
 * Payload format placeholder:
 *   salonos://clock?sid=st_001&pos=pos_a&t=<epoch>&nonce=<8-hex>&sig=stub
 */
const ROTATE_MS = 10_000;

export function ClockQrDialog({
  open,
  onOpenChange,
  storeName = 'Dan Hana · Chinatown',
  storeId = 'st_001',
  posId = 'pos_a'
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  storeName?: string;
  storeId?: string;
  posId?: string;
}) {
  const t = useTranslations('cashier.clockQr');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [payload, setPayload] = useState(() => buildPayload(storeId, posId));
  const [now, setNow] = useState(() => new Date());

  // Only run intervals while dialog is open.
  useEffect(() => {
    if (!open) return;
    const rotateId = setInterval(() => setPayload(buildPayload(storeId, posId)), ROTATE_MS);
    const clockId = setInterval(() => setNow(new Date()), 1_000);
    return () => {
      clearInterval(rotateId);
      clearInterval(clockId);
    };
  }, [open, storeId, posId]);

  // Re-render QR on payload change.
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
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

function buildPayload(storeId: string, posId: string): string {
  const now = Date.now();
  // 8-hex nonce · stub signature (real HMAC in Phase 3 C8)
  const nonce = Math.floor(Math.random() * 0xffff_ffff).toString(16).padStart(8, '0');
  return `salonos://clock?sid=${storeId}&pos=${posId}&t=${now}&nonce=${nonce}&sig=stub`;
}
