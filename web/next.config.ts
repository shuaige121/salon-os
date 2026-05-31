import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/**
 * Dev-only API proxy target.
 *
 * When set (e.g. `API_DEV_PROXY_TARGET=http://localhost:8787` in
 * `web/.env.local`), Next's dev server rewrites `/api/*` to
 * `${API_DEV_PROXY_TARGET}/*`. Combined with
 * `NEXT_PUBLIC_API_BASE_URL="/api"` in `.env.local`, this makes the browser
 * talk to the same origin as the web app — so the HttpOnly `salon_os_session`
 * cookie set by wrangler dev actually lands where Next middleware reads it.
 *
 * Production deployments leave this env unset; rewrites become a no-op and
 * the client keeps calling `https://api.salonosg.com` directly (cookie is
 * shared via `AUTH_COOKIE_DOMAIN=.salonosg.com`).
 */
const API_DEV_PROXY_TARGET = process.env.API_DEV_PROXY_TARGET;

/**
 * Phase 3 P1 #5 — App-level security headers.
 *
 * Applied to every route (`/(.*)`) by Next's headers() hook. Rationale:
 *   - X-Frame-Options: DENY           → block clickjacking even if CSP is
 *                                        bypassed by an upstream proxy.
 *   - X-Content-Type-Options: nosniff → stop MIME sniffing attacks.
 *   - Referrer-Policy                 → strict-origin-when-cross-origin
 *                                        keeps referrer off third parties
 *                                        but preserves same-origin paths.
 *   - Permissions-Policy              → camera/mic/geo explicitly denied;
 *                                        no A2-A5 page needs them.
 *   - Content-Security-Policy         → locked-down defaults; inline styles
 *                                        + scripts allowed for Next/Tailwind;
 *                                        connect-src only our own API; frame
 *                                        ancestors denied (double-belt with
 *                                        X-Frame-Options); base/form locked
 *                                        to same origin.
 *
 * `connect-src` includes `https://api.salonosg.com` (prod API host) and
 * `https:` fallback. When the dev proxy is active the browser still talks
 * to the same origin (`/api/*`) so `self` covers it; no dev-only exemption
 * is required.
 */
const SECURITY_HEADERS = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=()'
  },
  {
    // Polish-3 (2026-04-24) — allow Cloudflare Insights beacon + Google Fonts.
    //   · `static.cloudflareinsights.com` hosts `beacon.min.js` (Web Analytics).
    //     Without it in `script-src`, CSP blocks CF auto-injection and every
    //     page logs a CSP violation.
    //   · `fonts.googleapis.com` serves the @font-face CSS; `fonts.gstatic.com`
    //     serves the actual woff2 files. Both needed so the Classical Warm
    //     skin's Noto Serif SC (宋体) renders as-designed instead of falling
    //     back to the system serif.
    // Frame-ancestors stays 'none', no wildcards, no 'unsafe-eval'.
    key: 'Content-Security-Policy',
    value:
      "default-src 'self'; " +
      // DEMO/dev：dev 模式下 Next/React 用 eval 做 fast-refresh，必须放行
      // 'unsafe-eval' 否则 React 无法 hydrate、所有按钮失效。生产构建不设
      // NEXT_PUBLIC_DEMO_MODE 时回到无 unsafe-eval 的严格策略。
      `script-src 'self' 'unsafe-inline' ${
        process.env.NEXT_PUBLIC_DEMO_MODE === '1' ? "'unsafe-eval' " : ''
      }https://static.cloudflareinsights.com; ` +
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
      "img-src 'self' data: https:; " +
      `connect-src 'self' https://api.salonosg.com https://static.cloudflareinsights.com${
        process.env.NEXT_PUBLIC_DEMO_MODE === '1' ? ' ws: wss:' : ''
      }; ` +
      "font-src 'self' data: https://fonts.gstatic.com; " +
      "frame-ancestors 'none'; " +
      "base-uri 'self'; " +
      "form-action 'self';"
  }
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // DEMO-ONLY (dev): allow the public cloudflared quick-tunnel host to reach
  // the dev server's /_next/* assets + server actions without cross-origin
  // blocking. No effect on production builds. Safe to remove with the demo.
  allowedDevOrigins: ['*.trycloudflare.com', 'demo.salonosg.com', '*.salonosg.com'],
  // Workers edge runtime does not support Image Optimization; let <Image> fall
  // through to native <img> so the static deploy works. A2-A5 can opt-in to CF
  // loader per-image later if needed.
  images: { unoptimized: true },
  // PWA icons / manifest live under public/. No extra config needed for that.
  experimental: {
    // Keep CSS behaviour strict so A2-A5 can reason about shadcn CSS var order.
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: SECURITY_HEADERS
      }
    ];
  },
  async rewrites() {
    if (!API_DEV_PROXY_TARGET) return [];
    // Strip trailing slash to avoid `//` in the destination.
    const target = API_DEV_PROXY_TARGET.replace(/\/+$/, '');
    return [
      {
        source: '/api/:path*',
        destination: `${target}/:path*`
      }
    ];
  }
};

export default withNextIntl(nextConfig);
