import type { Metadata } from 'next';
import Link from 'next/link';
import { setRequestLocale } from 'next-intl/server';
import type { Locale } from '@salon-os/shared';

type LocaleText = Record<Locale, string>;

const VARIANTS: Array<{
  slug: string;
  ord: string;
  name: LocaleText;
  tagline: LocaleText;
  designer: string;
  persona: LocaleText;
  className: string;
  preview: 'mrrj' | 'ipad' | 'cmd' | 'wallet' | 'editorial' | 'kenya';
}> = [
  {
    slug: 'mrrj-tribute',
    ord: '01',
    name: { 'zh-CN': '茂日致敬', en: 'mrrj Tribute' },
    tagline: {
      'zh-CN': '中国老 ERP 风 · 表格 + F1-F4 热键 · 一屏全显',
      en: 'Legacy ERP density · F-key shortcuts · zero scroll'
    },
    designer: 'Sonnet · A1',
    persona: {
      'zh-CN': '用 mrrj 5 年的资深收银员',
      en: 'Veteran cashier · 5+ yr on mrrj'
    },
    className: 'bg-rose-950 text-rose-50',
    preview: 'mrrj'
  },
  {
    slug: 'ipad-pos',
    ord: '02',
    name: { 'zh-CN': 'iPad 现代', en: 'iPad Modern' },
    tagline: {
      'zh-CN': 'Square 风 · 大色块网格 · 触摸优先',
      en: 'Square / Toast vibe · color tiles · touch-first'
    },
    designer: 'Sonnet · A2',
    persona: {
      'zh-CN': '入职第一天的新员工',
      en: 'First-day staff · zero training'
    },
    className: 'bg-emerald-600 text-white',
    preview: 'ipad'
  },
  {
    slug: 'cmd-palette',
    ord: '03',
    name: { 'zh-CN': '命令面板', en: 'Command Palette' },
    tagline: {
      'zh-CN': 'Linear 风 · ⌘K 一切 · 键盘驱动',
      en: 'Linear style · ⌘K everything · keyboard-first'
    },
    designer: 'Sonnet · A3',
    persona: {
      'zh-CN': '鼠标都嫌慢的资深员工',
      en: 'Power user · keyboard supremacy'
    },
    className: 'bg-neutral-900 text-neutral-50',
    preview: 'cmd'
  },
  {
    slug: 'wallet-card',
    ord: '04',
    name: { 'zh-CN': '钱包卡片', en: 'Wallet Card' },
    tagline: {
      'zh-CN': 'Apple Wallet 风 · 单手手机 · 毛玻璃',
      en: 'Apple Wallet · one-hand · frosted glass'
    },
    designer: 'Sonnet · A4',
    persona: {
      'zh-CN': '店外移动结账 · 上门服务',
      en: 'Mobile checkout · home service'
    },
    className: 'bg-gradient-to-br from-violet-950 via-indigo-900 to-slate-900 text-white',
    preview: 'wallet'
  },
  {
    slug: 'minimal-claude',
    ord: '05',
    name: { 'zh-CN': '杂志极简', en: 'Editorial Minimal' },
    tagline: {
      'zh-CN': '杂志感 · Instrument Serif · vermilion',
      en: 'Magazine spread · Instrument Serif · vermilion'
    },
    designer: 'Opus · A5 · Claude frontend-design skill',
    persona: {
      'zh-CN': '审美洁癖 · 高端店接待',
      en: 'Refined taste · luxury reception'
    },
    className: 'bg-[#F5F1E8] text-[#0E0E0E]',
    preview: 'editorial'
  },
  {
    slug: 'minimal-huashu',
    ord: '06',
    name: { 'zh-CN': '空 · 东方禅', en: 'Kenya Hara · Emptiness' },
    tagline: {
      'zh-CN': '0.5px 发丝 · 一二三汉字 · 印 赤土签章',
      en: '0.5px hairlines · CJK numerals · vermilion seal'
    },
    designer: 'Opus · A6 · huashu-design skill',
    persona: {
      'zh-CN': '日式 salon · 手作小店',
      en: 'Japanese salon · artisan shop'
    },
    className: 'bg-[#FAF8F4] text-[#1a1a1a]',
    preview: 'kenya'
  }
];

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const isZh = locale === 'zh-CN';
  return {
    title: isZh
      ? 'POS 风格画廊 · Salon OS'
      : 'POS Style Gallery · Salon OS',
    description: isZh
      ? '6 个收银台界面变体 · 由 6 个 AI agent 用不同设计哲学并行设计 · 茂日致敬 / iPad / 命令面板 / Wallet / Claude 杂志 / huashu 空'
      : '6 cashier UI variants designed in parallel by 6 AI agents — pick the one that fits your salon.',
    alternates: {
      canonical: `/${locale}/cf`,
      languages: {
        'zh-CN': '/zh-CN/cf',
        en: '/en/cf'
      }
    }
  };
}

function Preview({ kind }: { kind: (typeof VARIANTS)[number]['preview'] }) {
  switch (kind) {
    case 'mrrj':
      return (
        <div className="flex h-full flex-col gap-1 font-mono text-[9px] leading-tight">
          <div className="flex justify-between border-b border-rose-300/40 pb-1">
            <span>F1 单据 F2 客户 F3 服务 F4 收款</span>
            <span className="opacity-60">{'<'}store_dan_hana{'>'}</span>
          </div>
          {[
            ['001', '剪发', '¥ 88', '阿强'],
            ['002', '染发', '¥ 380', 'Linda'],
            ['003', '储值', '¥ 1000', 'Joe']
          ].map((r, i) => (
            <div key={i} className="grid grid-cols-[20px_1fr_60px_50px] gap-2 border-b border-rose-300/20 py-0.5">
              {r.map((c, j) => (
                <span key={j} className={j === 2 ? 'text-right tabular-nums' : ''}>
                  {c}
                </span>
              ))}
            </div>
          ))}
          <div className="mt-auto flex justify-between border-t border-rose-300/40 pt-1 text-[10px]">
            <span>合计</span>
            <span className="tabular-nums">¥ 1,468.00</span>
          </div>
        </div>
      );
    case 'ipad':
      return (
        <div className="grid h-full grid-cols-3 gap-1.5">
          {['💇', '🧖', '💅', '✂️', '💆', '👗'].map((e, i) => (
            <div
              key={i}
              className="flex flex-col items-center justify-center rounded-md bg-white/15 backdrop-blur"
            >
              <span className="text-2xl">{e}</span>
              <span className="text-[8px] opacity-80">$48</span>
            </div>
          ))}
        </div>
      );
    case 'cmd':
      return (
        <div className="flex h-full flex-col font-mono text-[9px]">
          <div className="flex items-center gap-1.5 border-b border-neutral-700 pb-1">
            <span className="rounded border border-neutral-600 px-1 py-0.5 text-[8px] opacity-70">⌘K</span>
            <span className="opacity-50">type to search…</span>
          </div>
          <div className="mt-1 space-y-0.5">
            <div className="rounded bg-white/5 px-1 py-0.5">↳ Add service · cut</div>
            <div className="px-1 py-0.5 opacity-60">↳ Find customer · 9123</div>
            <div className="px-1 py-0.5 opacity-60">↳ Apply discount 10%</div>
          </div>
          <div className="mt-auto flex justify-between text-[8px] opacity-50">
            <span>↑↓ navigate</span>
            <span>↵ run · esc close</span>
          </div>
        </div>
      );
    case 'wallet':
      return (
        <div className="flex h-full flex-col gap-1.5">
          <div className="rounded-lg bg-white/[0.08] p-2 backdrop-blur">
            <div className="text-[8px] opacity-60">Customer</div>
            <div className="text-xs font-medium">Linda · 9123 4567</div>
          </div>
          <div className="rounded-lg bg-white/[0.08] p-2 backdrop-blur">
            <div className="flex justify-between text-[9px]">
              <span>Cut + Color</span>
              <span className="tabular-nums">$148.00</span>
            </div>
          </div>
          <div className="mt-auto rounded-full bg-violet-500 py-1.5 text-center text-[9px] font-medium shadow-lg shadow-violet-500/30">
            Pay $148.00
          </div>
        </div>
      );
    case 'editorial':
      return (
        <div className="relative flex h-full flex-col font-serif">
          <div className="text-[8px] uppercase tracking-[0.2em] opacity-60">Issue No. 365</div>
          <div className="mt-1 text-[10px] opacity-50">— THE COUNTER</div>
          <div className="my-1.5 h-px w-full bg-[#0E0E0E]/20" />
          <div className="flex items-baseline gap-2">
            <span className="font-serif text-3xl italic leading-none">A</span>
            <span className="text-[9px] opacity-70">cut, a color,</span>
          </div>
          <div className="text-[9px] opacity-70">and the page that holds it.</div>
          <div className="mt-auto flex items-baseline justify-between border-t border-[#0E0E0E]/20 pt-1">
            <span className="text-[8px] uppercase tracking-widest opacity-60">Total</span>
            <span className="font-serif text-lg leading-none">
              $48<sup className="text-[8px]">.00</sup>
            </span>
          </div>
          <div className="absolute right-0 top-1/2 h-px w-3 bg-[#C8102E]" />
        </div>
      );
    case 'kenya':
      return (
        <div className="flex h-full flex-col">
          <div className="text-[8px] tracking-[0.5em] opacity-60">空 · 收银</div>
          <div className="mt-2 flex h-px w-full bg-[#1a1a1a]/30" />
          <div className="my-3 flex items-baseline gap-3">
            {['一', '二', '三', '四', '五'].map((c, i) => (
              <span key={i} className={`text-xs ${i === 1 ? 'opacity-100' : 'opacity-30'}`}>
                {c}
              </span>
            ))}
          </div>
          <div className="mt-auto flex items-end justify-between">
            <div className="space-y-0.5 text-[9px]">
              <div className="opacity-60">Linda</div>
              <div className="font-mono tabular-nums">¥ 480</div>
            </div>
            <div className="flex h-7 w-7 items-center justify-center border border-[#A0501C] text-[10px] text-[#A0501C]">
              印
            </div>
          </div>
        </div>
      );
  }
}

export default async function CashierGalleryPage({
  params
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const isZh = locale === 'zh-CN';
  const t = {
    eyebrow: '/cf · cashier styles',
    title: isZh ? 'POS 风格画廊' : 'POS Style Gallery',
    sub: isZh
      ? '6 个收银台界面变体 · 6 个 AI agent 用不同设计哲学并行设计 · 找你店里最合适的一种'
      : '6 cashier UI variants · designed in parallel by 6 AI agents · pick the one that fits your salon',
    open: isZh ? '查看' : 'Open',
    persona: isZh ? '面向' : 'For',
    designer: isZh ? '设计' : 'Designer',
    mockNote: isZh
      ? 'Mock 登录 · 任意密码 · 手机号前缀 9001=老板 / 9002=财务 / 9003=店长 / 其他=员工'
      : 'Mock auth · any password · prefix 9001=boss / 9002=finance / 9003=manager / other=staff',
    loginCta: isZh ? '登录页' : 'Login',
    salesCta: isZh ? '销售落地页' : 'Sales page'
  };

  return (
    <main className="min-h-screen bg-background">
      <div className="mx-auto max-w-6xl px-6 py-16 lg:py-24">
        <header className="mb-16 max-w-3xl">
          <p className="mb-4 font-mono text-xs uppercase tracking-[0.25em] text-muted-foreground">
            {t.eyebrow}
          </p>
          <h1 className="mb-6 text-4xl font-semibold tracking-tight lg:text-6xl">{t.title}</h1>
          <p className="text-lg leading-relaxed text-muted-foreground">{t.sub}</p>
        </header>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {VARIANTS.map((v) => (
            <Link
              key={v.slug}
              href={`/${locale}/cashier-styles/${v.slug}`}
              className={`group relative flex flex-col overflow-hidden rounded-2xl border border-border/40 ${v.className} aspect-[4/5] transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl hover:shadow-foreground/10`}
            >
              <div className="flex flex-1 flex-col p-5">
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-widest opacity-60">
                    {v.ord} / 06
                  </span>
                  <span className="font-mono text-[10px] opacity-60">{v.designer}</span>
                </div>
                <div className="mb-4 flex-1 rounded-md border border-current/10 bg-current/[0.04] p-3">
                  <Preview kind={v.preview} />
                </div>
                <h2 className="mb-1 text-lg font-semibold leading-tight">{v.name[locale]}</h2>
                <p className="mb-2 text-sm leading-relaxed opacity-85">{v.tagline[locale]}</p>
                <p className="text-xs opacity-60">
                  {t.persona} · {v.persona[locale]}
                </p>
              </div>
              <div className="flex items-center justify-between border-t border-current/10 px-5 py-2.5 text-xs">
                <span className="font-mono opacity-50">/{v.slug}</span>
                <span className="font-medium opacity-0 transition-opacity group-hover:opacity-100">
                  {t.open} →
                </span>
              </div>
            </Link>
          ))}
        </div>

        <footer className="mt-16 space-y-2 border-t border-border pt-8 text-sm text-muted-foreground">
          <p>{t.mockNote}</p>
          <p className="space-x-3">
            <Link href={`/${locale}/login`} className="underline underline-offset-2 hover:no-underline">
              {t.loginCta}
            </Link>
            <span>·</span>
            <Link href={`/${locale}/sales`} className="underline underline-offset-2 hover:no-underline">
              {t.salesCta}
            </Link>
          </p>
        </footer>
      </div>
    </main>
  );
}
