import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Workers edge runtime does not support Image Optimization; let <Image> fall
  // through to native <img> so the static deploy works. A2-A5 can opt-in to CF
  // loader per-image later if needed.
  images: { unoptimized: true },
  // PWA icons / manifest live under public/. No extra config needed for that.
  experimental: {
    // Keep CSS behaviour strict so A2-A5 can reason about shadcn CSS var order.
  },
  // Security response headers (the app serves authed dashboards / PII gated only
  // by a session cookie). `frame-ancestors 'none'` + X-Frame-Options stop
  // clickjacking; a full script-src CSP needs nonces and is deferred so it can be
  // tested without breaking Next/Tailwind inline assets.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains'
          }
        ]
      }
    ];
  }
};

export default withNextIntl(nextConfig);
