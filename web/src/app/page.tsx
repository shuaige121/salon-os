import { redirect } from 'next/navigation';
import { routing } from '@/i18n/routing';

// next-intl middleware should have already redirected us, but keep a server
// redirect as belt-and-braces for static / edge misses.
export default function RootIndex() {
  redirect(`/${routing.defaultLocale}`);
}
