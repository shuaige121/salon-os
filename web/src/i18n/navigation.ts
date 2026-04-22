import { createNavigation } from 'next-intl/navigation';
import { routing } from './routing';

/** Locale-aware next/link + next/navigation drop-ins. */
export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
