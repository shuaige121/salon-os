'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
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
 * Bind-new-device dialog (ATTENDANCE-DESIGN §4 · §11 + scope §5).
 *
 * Shows a 5-minute rotating "bind QR" — in this MVP the QR is a signed JWT
 * stub that the mobile client echoes back on first submit. The dialog owns:
 *   - countdown (5 min)
 *   - rotate the payload whenever countdown reaches 0
 *   - refresh button for the rare "員工錯過視窗" case
 *
 * Visual: Dialog is rounded-xl (design-system §3) + the QR is a CSS checkerboard
 * placeholder so we avoid shipping a QR-rendering dep in MVP. Real QR PNG data
 * URI will slot in once C-B1 signs real payloads.
 */
export function BindDeviceDialog({
  open,
  onOpenChange,
  employeeId,
  employeeName
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  employeeId: string;
  employeeName: string;
}) {
  const t = useTranslations('staff.bindDialog');
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [nonce, setNonce] = useState(() => Math.random().toString(36).slice(2, 10));

  useEffect(() => {
    if (!open) return;
    // Reset on open
    setSecondsLeft(300);
    setNonce(Math.random().toString(36).slice(2, 10));
    const id = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          // Auto-rotate & reset countdown when it hits 0
          setNonce(Math.random().toString(36).slice(2, 10));
          return 300;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [open]);

  // Mock bind payload: a compact base64-ish string for display.
  const payload = useMemo(
    () =>
      `sos-bind:${employeeId}:${nonce}:${Math.floor(Date.now() / 1000)}`,
    [employeeId, nonce]
  );

  // Deterministic checkerboard "QR" pattern seeded by nonce hash
  const cells = useMemo(() => {
    const h = payload
      .split('')
      .reduce((acc, c) => (acc * 33 + c.charCodeAt(0)) >>> 0, 5381);
    const grid: boolean[] = [];
    for (let i = 0; i < 21 * 21; i++) {
      const bit = (h >> (i % 30)) ^ (i * 2654435761);
      grid.push((bit & 1) === 1);
    }
    return grid;
  }, [payload]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>
            {t('sub')} · {employeeName}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col items-center gap-4 py-2">
          <div className="rounded-lg border border-border-strong bg-surface-elev p-3 shadow-sm">
            <div
              className="grid h-56 w-56 grid-cols-[repeat(21,minmax(0,1fr))] gap-0 bg-white"
              aria-label={payload}
            >
              {cells.map((on, i) => (
                <span
                  key={i}
                  className={on ? 'bg-foreground' : 'bg-transparent'}
                  aria-hidden
                />
              ))}
            </div>
          </div>
          <p className="font-mono text-xs tabular-nums text-muted-foreground">
            {t('expires', { seconds: secondsLeft })}
          </p>
        </div>
        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => {
              setNonce(Math.random().toString(36).slice(2, 10));
              setSecondsLeft(300);
            }}
          >
            {t('refresh')}
          </Button>
          <Button onClick={() => onOpenChange(false)}>{t('done')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
