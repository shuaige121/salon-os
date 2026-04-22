import type { Metadata, Viewport } from 'next';
import { Inter, Fraunces, Geist_Mono } from 'next/font/google';
import './globals.css';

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

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="zh-CN"
      suppressHydrationWarning
      className={`${inter.variable} ${fraunces.variable} ${geistMono.variable}`}
    >
      <body className="min-h-screen bg-background text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}
