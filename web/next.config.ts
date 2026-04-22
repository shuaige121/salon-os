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
  }
};

export default withNextIntl(nextConfig);
