import createIntlMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { routing } from './i18n/routing';
import { SESSION_COOKIE } from './lib/auth/session-cookie';

const intlMiddleware = createIntlMiddleware(routing);

/**
 * Routes that should NOT trigger the auth redirect even when no session
 * cookie is present. All are public by design:
 *   /[locale]/login            — the form itself
 *   /[locale]/c/*              — customer self-service
 *   /[locale]/demo             — design QA page (A2-A5 reference)
 *   /_next/*, /favicon.ico, /manifest.json, /icon-*.png, /sw.js — assets
 */
const PUBLIC_SEGMENTS = ['/login', '/c', '/demo'];

function stripLocale(pathname: string): string {
  for (const locale of routing.locales) {
    if (pathname === `/${locale}`) return '/';
    if (pathname.startsWith(`/${locale}/`)) return pathname.slice(locale.length + 1);
  }
  return pathname;
}

function isPublic(pathname: string): boolean {
  const bare = stripLocale(pathname);
  if (bare === '/' || bare === '') return true;
  return PUBLIC_SEGMENTS.some((seg) => bare === seg || bare.startsWith(`${seg}/`));
}

export default function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // 1. Let next-intl resolve locale + rewrite first.
  const intlResponse = intlMiddleware(request);

  // 2. After locale is resolved, gate non-public routes behind the mock session
  //    cookie. Real JWT enforcement arrives in C8 (backend).
  if (!isPublic(pathname)) {
    const hasSession = request.cookies.get(SESSION_COOKIE)?.value === '1';
    if (!hasSession) {
      // Preserve locale in the redirect so en users stay on /en/login etc.
      const localeMatch = routing.locales.find(
        (l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`)
      );
      const locale = localeMatch ?? routing.defaultLocale;
      const loginUrl = new URL(`/${locale}/login`, request.url);
      if (pathname !== `/${locale}/login`) {
        loginUrl.searchParams.set('next', pathname + search);
      }
      return NextResponse.redirect(loginUrl);
    }
  }

  return intlResponse;
}

export const config = {
  // Match everything except static assets, service worker, favicon, and the
  // manifest/icons. Keep this in sync with the PWA asset list in public/.
  matcher: [
    '/((?!_next|api|favicon\\.ico|manifest\\.json|sw\\.js|workbox-.*|icon-.*|apple-touch-icon.*|robots\\.txt).*)'
  ]
};
