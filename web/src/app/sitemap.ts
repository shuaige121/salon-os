import type { MetadataRoute } from 'next';
import { routing } from '@/i18n/routing';

/**
 * Dynamic sitemap for the public marketing surface.
 *
 * Next.js 13+ App Router convention: this file at /sitemap.ts is served at
 * /sitemap.xml. We list the public, indexable pages only (marketing + customer
 * self-service shell). Authenticated app routes are excluded.
 *
 * Each path is emitted twice — once per locale — with a `languages` map so
 * Google honours hreflang. `x-default` points at zh-CN (primary audience: SG
 * salon owners reading Chinese).
 *
 * Source of truth for paths: src/middleware.ts PUBLIC_SEGMENTS.
 */

const SITE_ORIGIN = 'https://sales.salonosg.com';

type PublicPath = {
  /** path under the locale segment, e.g. '/sales' or '' for landing */
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'];
  priority: number;
};

const PUBLIC_PATHS: PublicPath[] = [
  { path: '/sales', changeFrequency: 'weekly', priority: 1.0 },
  { path: '/c', changeFrequency: 'monthly', priority: 0.6 },
  // `/cf` is the customer-facing complaint form (CR contract; reachable today
  // as /c on the customer shell). When CF gets its own segment we surface it
  // here too so search engines can pick up both URLs cleanly.
  { path: '/cf', changeFrequency: 'monthly', priority: 0.5 }
];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const entries: MetadataRoute.Sitemap = [];

  for (const { path, changeFrequency, priority } of PUBLIC_PATHS) {
    for (const locale of routing.locales) {
      const url = `${SITE_ORIGIN}/${locale}${path}`;
      const languages: Record<string, string> = {};
      for (const peer of routing.locales) {
        languages[peer] = `${SITE_ORIGIN}/${peer}${path}`;
      }
      languages['x-default'] = `${SITE_ORIGIN}/${routing.defaultLocale}${path}`;

      entries.push({
        url,
        lastModified: now,
        changeFrequency,
        priority,
        alternates: { languages }
      });
    }
  }

  return entries;
}
