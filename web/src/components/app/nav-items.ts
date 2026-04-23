import type { ComponentType } from 'react';
import {
  BadgeDollarSign,
  BarChart3,
  Bell,
  Boxes,
  Home,
  MessageCircle,
  MessageSquareWarning,
  Receipt,
  Settings,
  Share2,
  ShoppingCart,
  Sparkles,
  Users,
  UsersRound
} from 'lucide-react';

/**
 * Primary navigation (desktop sidebar + mobile drawer). Order matches mrrj's
 * top nav plus the promoted Cashier entry — POS buried inside "单据 → 消费"
 * is lifted to tier-1 per MRRJ-REFERENCE.md §1.
 *
 * `key` matches a key in `messages.nav.*`, so A2-A5 consume labels via
 * `useTranslations('nav')`. Never hardcode Chinese / English strings here.
 */
export interface NavItem {
  key: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
  highlight?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', href: '/dashboard', icon: Home },
  { key: 'cashier', href: '/cashier', icon: ShoppingCart, highlight: true },
  { key: 'reports', href: '/reports', icon: BarChart3 },
  { key: 'members', href: '/members', icon: Users },
  { key: 'staff', href: '/staff', icon: UsersRound },
  { key: 'inventory', href: '/inventory', icon: Boxes },
  { key: 'bills', href: '/bills', icon: Receipt },
  { key: 'schemes', href: '/schemes', icon: BadgeDollarSign },
  { key: 'wa', href: '/wa/history', icon: MessageCircle },
  { key: 'complaints', href: '/complaints', icon: MessageSquareWarning },
  { key: 'notify', href: '/notify', icon: Bell },
  { key: 'share', href: '/share', icon: Share2 },
  { key: 'settings', href: '/settings', icon: Settings }
];

export { Sparkles };
