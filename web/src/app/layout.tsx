import type { Metadata, Viewport } from 'next';
import { Inter, Fraunces, Geist_Mono } from 'next/font/google';
import { getServerSkinId } from '@/lib/themes/server';
import './globals.css';

/**
 * Polish-1 — `__name` runtime polyfill.
 *
 * OpenNext's Cloudflare Worker bundler ships `next-themes`' SSR inline script
 * through esbuild with `--keep-names`, which wraps every named function in a
 * call to the `__name(fn, 'name')` helper. The helper is injected by esbuild
 * at build time for module scopes, but the inline script sent down from the
 * server executes in a fresh `window` scope that has no such global. Result:
 * every page throws `ReferenceError: __name is not defined` before React
 * hydrates, which was showing up as a PAGEERROR on every route.
 *
 * We inject a tiny idempotent polyfill as a raw inline <script> in <head> so
 * it evaluates before the next-themes bootstrapper's IIFE runs. Mirrors
 * esbuild's actual `__name` semantics (set `fn.name` if possible, otherwise
 * no-op) without pulling esbuild into our runtime. `next/script` with
 * `beforeInteractive` works in Pages Router but is less reliable inside a
 * nested route's <head> block under App Router, so we use a plain <script>
 * which App Router honours verbatim.
 */
const NAME_POLYFILL_SRC =
  "window.__name=window.__name||function(fn,name){try{Object.defineProperty(fn,'name',{value:name,configurable:true})}catch(_){}return fn;};";

// Loaded once at the root so every locale + route group picks them up. Three
// families per DESIGN-SYSTEM.md §2: Inter (body), Fraunces italic (display),
// Geist Mono (numbers / code).
const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap'
});

const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  style: ['italic', 'normal'],
  display: 'swap'
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  display: 'swap'
});

export const metadata: Metadata = {
  title: {
    default: 'Salon OS',
    template: '%s · Salon OS'
  },
  description:
    'Salon OS — Singapore multi-store salon operating system. Cashier, members, staff, reports, compliance.',
  applicationName: 'Salon OS',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Salon OS'
  },
  icons: {
    icon: [
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' }
    ],
    apple: [{ url: '/apple-touch-icon.png' }]
  }
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  // Warm cream matches --color-background so the status bar doesn't jar on
  // mobile standalone PWA launches.
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#faf9f5' },
    { media: '(prefers-color-scheme: dark)', color: '#272421' }
  ]
};

export default async function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  // Wave A · Read the `salon_os_skin` cookie server-side so the initial
  // HTML payload already carries `data-skin="<id>"`. This eliminates the
  // flash-of-wrong-skin on hydration for returning users.
  const skinId = await getServerSkinId();

  return (
    <html
      lang="zh-CN"
      suppressHydrationWarning
      data-skin={skinId}
      className={`${inter.variable} ${fraunces.variable} ${geistMono.variable}`}
    >
      <head>
        {/* Polish-1 — inline __name polyfill, must run before next-themes. */}
        <script
          id="__name-polyfill"
          dangerouslySetInnerHTML={{ __html: NAME_POLYFILL_SRC }}
        />
      </head>
      <body className="min-h-screen bg-background text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}
