/**
 * Device fingerprint — ATTENDANCE-DESIGN §4.
 *
 * Runs on the employee's PWA before /attendance/clock-in. Deterministic per
 * (UA, screen, tz, CPU, WebGL, audio). We hash with SHA-256 and trim to the
 * first 32 hex chars so it stays compact in the `att-bound` cookie.
 *
 * Caveat: this is best-effort (Phase 3 will add a proper anti-spoof pipeline).
 */
'use client';

export interface DeviceInfo {
  ua: string;
  platform: string;
  lang: string;
  tz: string;
  screen: string;
  colors: number;
  cpus: number;
  memory: number;
  webgl: string;
  audio: string;
}

function getWebGLRenderer(): string {
  if (typeof window === 'undefined') return 'ssr';
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl) return 'no-webgl';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return gl.getParameter(gl.RENDERER) as string;
    return gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) as string;
  } catch {
    return 'err';
  }
}

function getAudioFingerprint(): string {
  if (typeof window === 'undefined') return 'ssr';
  const AudioContextCtor =
    (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) return 'no-audio';
  try {
    const ctx = new AudioContextCtor();
    const rate = ctx.sampleRate;
    const state = ctx.state;
    ctx.close?.().catch(() => undefined);
    return `${rate}-${state}`;
  } catch {
    return 'err';
  }
}

function bufToHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function collectDeviceInfo(): DeviceInfo {
  if (typeof navigator === 'undefined') {
    return {
      ua: 'ssr',
      platform: 'ssr',
      lang: 'ssr',
      tz: 'ssr',
      screen: '0x0@1',
      colors: 24,
      cpus: 0,
      memory: 0,
      webgl: 'ssr',
      audio: 'ssr'
    };
  }
  const navExt = navigator as Navigator & { deviceMemory?: number };
  return {
    ua: navigator.userAgent,
    platform: navigator.platform ?? 'unknown',
    lang: navigator.language,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    screen: `${screen.width}x${screen.height}@${window.devicePixelRatio ?? 1}`,
    colors: screen.colorDepth,
    cpus: navigator.hardwareConcurrency ?? 0,
    memory: navExt.deviceMemory ?? 0,
    webgl: getWebGLRenderer(),
    audio: getAudioFingerprint()
  };
}

export async function fingerprint(info?: DeviceInfo): Promise<string> {
  const d = info ?? collectDeviceInfo();
  const json = JSON.stringify(d, Object.keys(d).sort());
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    // Non-crypto fallback (old browsers / non-secure HTTP contexts). Derive 4
    // independent salted FNV-1a hashes so the 32 hex chars carry ~128 bits — the
    // old `repeat(4)` emitted the SAME 8 chars four times (only ~32 bits, i.e.
    // many devices could collide on a fingerprint a backend might trust).
    const fnv = (s: string): string => {
      let h = 2166136261;
      for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = (h * 16777619) >>> 0;
      }
      return (h >>> 0).toString(16).padStart(8, '0');
    };
    const parts = ['a', 'b', 'c', 'd'].map((salt) => fnv(`${salt}:${json}:${salt}`));
    return `nocrypto${parts.join('').slice(0, 32)}`;
  }
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(json));
  return bufToHex(hash).slice(0, 32);
}

/** Get GPS with 8s timeout per ATTENDANCE-DESIGN §5. Resolves to null on failure. */
export function getGps(): Promise<{
  lat: number;
  lng: number;
  accuracy: number;
} | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve(null);
    const fallback = setTimeout(() => resolve(null), 8500);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(fallback);
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy
        });
      },
      () => {
        clearTimeout(fallback);
        resolve(null);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  });
}
