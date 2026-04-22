'use client';

import { useEffect } from 'react';

/**
 * Registers `/sw.js` on the client. Harmless in dev — the SW only caches
 * GETs from the same origin. Toggle off via `NEXT_PUBLIC_DISABLE_SW=1` when
 * diagnosing cache-related bugs.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NEXT_PUBLIC_DISABLE_SW === '1') return;
    const register = () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        /* swallow — logged by the browser devtools */
      });
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }, []);
  return null;
}
