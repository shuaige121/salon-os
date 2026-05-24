import Link from 'next/link';
import {
  ArrowDown,
  ArrowRight,
  BarChart3,
  CalendarClock,
  Check,
  CreditCard,
  MessageCircle,
  MessageSquare,
  Minus,
  ShieldCheck,
  Users
} from 'lucide-react';
import {
  pickMessages,
  WHATSAPP_LINK_INTRO_EN,
  WHATSAPP_LINK_INTRO_ZH,
  WHATSAPP_NUMBER,
  type CompetitorRow,
  type Messages
} from './_messages';

/**
 * /sales — Salon OS marketing landing page · "Engineered Light" redesign.
 *
 * Design language (scoped to [data-page='sales'] in globals.css — the app's
 * cinnamon/cream Claude theme is intentionally NOT used here):
 *   - Monochrome ink-on-white + ONE cobalt accent used surgically.
 *   - Hairline grid (border-l/border-t container + border-r/border-b cells)
 *     instead of floating shadow cards — reads like a technical spec sheet.
 *   - Geist Mono for eyebrows / labels / money / indices; Inter tight for
 *     headings. No Fraunces italic, no Sparkles, no gradient blobs.
 *   - A real product window in the hero (data sourced from caseStudy.metrics).
 *
 * Sections: nav · hero · spec strip · pain compare · 6 features · pricing ·
 * competitor table · case study · FAQ · final CTA · footer.
 *
 * Copy / claims source of truth: ./_messages.ts (do NOT touch /messages/*.json,
 * do NOT invent prices / metrics / features still flagged ⏸ in PROGRESS.md).
 */

type M = Messages;

const FEATURE_ICONS = [
  CreditCard, // POS
  Users, // Members & cards
  CalendarClock, // Staff & attendance
  BarChart3, // Reports
  ShieldCheck, // SG compliance
  MessageSquare // WhatsApp
];

const CONTAINER = 'mx-auto w-full max-w-[1180px] px-6';

type PageProps = { params: Promise<{ locale: string }> };

export default async function SalesPage({ params }: PageProps) {
  const { locale } = await params;
  const m = pickMessages(locale);
  const isZh = locale !== 'en';
  const waLink = locale === 'en' ? WHATSAPP_LINK_INTRO_EN : WHATSAPP_LINK_INTRO_ZH;

  return (
    <main className="flex flex-col">
      <TopNav m={m} waLink={waLink} />
      <Hero m={m} waLink={waLink} isZh={isZh} />
      <SpecStrip m={m} />
      <PainSection m={m} isZh={isZh} />
      <FeaturesSection m={m} />
      <PricingSection m={m} waLink={waLink} />
      <CompareSection m={m} />
      <CaseStudySection m={m} />
      <FaqSection m={m} />
      <FinalCta m={m} waLink={waLink} />
      <Footer m={m} />
    </main>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared atoms

/** Wordmark glyph — abstract "report lines" (POS/reports product), not Sparkles. */
function Mark() {
  return (
    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-[7px] bg-[var(--mk-ink)]">
      <svg
        viewBox="0 0 24 24"
        className="size-4"
        fill="none"
        stroke="#fff"
        strokeWidth={1.9}
        strokeLinecap="round"
      >
        <path d="M7 8h10M7 12h10M7 16h6" />
      </svg>
    </span>
  );
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="mk-mono text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--mk-muted)]">
      {children}
    </p>
  );
}

function SectionHead({
  eyebrow,
  title,
  sub
}: {
  eyebrow?: string;
  title: string;
  sub?: string;
}) {
  return (
    <div className="max-w-2xl">
      {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
      <h2 className="mt-3 text-balance text-3xl font-semibold tracking-tight text-[var(--mk-ink)] md:text-[2.5rem] md:leading-[1.1]">
        {title}
      </h2>
      {sub ? (
        <p className="mt-4 text-[15px] leading-relaxed text-[var(--mk-muted)]">{sub}</p>
      ) : null}
    </div>
  );
}

const BTN_PRIMARY =
  'inline-flex h-11 items-center justify-center gap-2 rounded-md bg-[var(--mk-ink)] px-5 text-sm font-medium text-white transition-colors hover:bg-neutral-800';
const BTN_OUTLINE =
  'inline-flex h-11 items-center justify-center gap-2 rounded-md border border-[var(--mk-line-strong)] px-5 text-sm font-medium text-[var(--mk-ink)] transition-colors hover:bg-[var(--mk-bg-soft)]';

// ─────────────────────────────────────────────────────────────────────────────
// Top nav

function TopNav({ m, waLink }: { m: M; waLink: string }) {
  const links: [string, string][] = [
    ['#features', m.nav.features],
    ['#pricing', m.nav.pricing],
    ['#compare', m.nav.compare],
    ['#faq', m.nav.faq]
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--mk-line)] bg-white/80 backdrop-blur supports-[backdrop-filter]:bg-white/70">
      <div className={`${CONTAINER} flex h-16 items-center justify-between`}>
        <Link href="#top" className="flex items-center gap-2.5">
          <Mark />
          <span className="text-[15px] font-semibold tracking-tight text-[var(--mk-ink)]">
            Salon OS
          </span>
        </Link>
        <nav className="hidden items-center gap-8 md:flex">
          {links.map(([href, label]) => (
            <a
              key={href}
              href={href}
              className="text-sm text-[var(--mk-muted)] transition-colors hover:text-[var(--mk-ink)]"
            >
              {label}
            </a>
          ))}
        </nav>
        <a
          href={waLink}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 items-center gap-2 rounded-md bg-[var(--mk-ink)] px-4 text-sm font-medium text-white transition-colors hover:bg-neutral-800"
        >
          <MessageCircle className="size-4" strokeWidth={1.75} />
          {m.nav.cta}
        </a>
      </div>
    </header>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Hero

function Hero({ m, waLink, isZh }: { m: M; waLink: string; isZh: boolean }) {
  return (
    <section id="top" className="border-b border-[var(--mk-line)]">
      <div
        className={`${CONTAINER} grid gap-12 py-16 md:py-24 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-14`}
      >
        <div className="min-w-0">
          <Eyebrow>{m.hero.eyebrow}</Eyebrow>
          <h1 className="mt-5 text-balance text-[2.05rem] font-semibold leading-[1.1] tracking-[-0.02em] text-[var(--mk-ink)] sm:text-5xl sm:leading-[1.04] lg:text-[3.4rem]">
            {m.hero.title}
          </h1>
          <p className="mt-5 max-w-xl text-[17px] font-medium leading-snug text-[var(--mk-ink)]">
            {m.hero.titleAccent}
          </p>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-[var(--mk-muted)]">
            {m.hero.sub}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a href={waLink} target="_blank" rel="noopener noreferrer" className={BTN_PRIMARY}>
              <MessageCircle className="size-4" strokeWidth={1.75} />
              {m.hero.cta}
              <ArrowRight className="size-4" strokeWidth={1.75} />
            </a>
            <a href="#pricing" className={BTN_OUTLINE}>
              {m.hero.secondary}
            </a>
          </div>
          <p className="mt-7 flex items-center gap-2.5 text-sm text-[var(--mk-muted)]">
            <span className="inline-block size-1.5 shrink-0 rounded-full bg-[var(--mk-accent)]" />
            {m.hero.proof}
          </p>
        </div>

        <HeroMock m={m} isZh={isZh} />
      </div>
    </section>
  );
}

/** Product window: a "monthly close" report screen built from caseStudy.metrics. */
function HeroMock({ m, isZh }: { m: M; isZh: boolean }) {
  const metrics = m.caseStudy.metrics;
  const head = metrics[0];
  const rest = metrics.slice(1);
  const tags = ['GST F5 .xml', 'IR8A AIS', 'CPF 2026', 'R2 SG'];

  if (!head) return null;

  return (
    <div className="min-w-0 lg:pl-2">
      <div className="overflow-hidden rounded-xl border border-[var(--mk-line)] bg-white shadow-[0_1px_0_rgba(10,10,10,0.03),0_28px_56px_-28px_rgba(10,10,10,0.22)]">
        {/* window chrome */}
        <div className="flex items-center gap-2 border-b border-[var(--mk-line)] bg-[var(--mk-bg-soft)] px-4 py-3">
          <span className="flex shrink-0 gap-1.5">
            <i className="size-2.5 rounded-full bg-neutral-300" />
            <i className="size-2.5 rounded-full bg-neutral-300" />
            <i className="size-2.5 rounded-full bg-neutral-300" />
          </span>
          <span className="mk-mono ml-2 min-w-0 truncate text-[11px] text-[var(--mk-muted)]">
            salonos.app/reports/close
          </span>
          <span className="ml-auto flex shrink-0 items-center gap-1.5">
            <i className="size-1.5 rounded-full bg-[var(--mk-accent)]" />
            <span className="mk-mono text-[10px] uppercase tracking-wider text-[var(--mk-muted)]">
              live · SGT
            </span>
          </span>
        </div>

        {/* headline metric */}
        <div className="p-6">
          <div className="flex items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="mk-mono text-[11px] uppercase tracking-wider text-[var(--mk-muted)]">
                {head.label}
              </p>
              <p className="mk-mono mk-tnum mt-1.5 text-[2.75rem] font-semibold leading-none tracking-tight text-[var(--mk-ink)]">
                {head.after}
              </p>
            </div>
            <span className="mk-mono inline-flex shrink-0 items-center gap-1 rounded-md bg-[var(--mk-accent-soft)] px-2 py-1 text-[11px] font-medium text-[var(--mk-accent-ink)]">
              <ArrowDown className="size-3" strokeWidth={2.25} />
              {(isZh ? '原 ' : 'was ') + head.before}
            </span>
          </div>

          <div className="my-5 h-px bg-[var(--mk-line)]" />

          <ul>
            {rest.map((row) => (
              <li
                key={row.label}
                className="flex items-center justify-between gap-3 border-t border-[var(--mk-line)] py-3 first:border-t-0"
              >
                <span className="mk-mono min-w-0 flex-1 truncate text-[12px] text-[var(--mk-muted)]">
                  {row.label}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="mk-mono mk-tnum text-[12px] text-neutral-400 line-through">
                    {row.before}
                  </span>
                  <ArrowRight className="size-3.5 shrink-0 text-neutral-300" strokeWidth={2} />
                  <span className="mk-mono mk-tnum text-[13px] font-semibold text-[var(--mk-ink)]">
                    {row.after}
                  </span>
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-5 flex flex-wrap gap-1.5 border-t border-[var(--mk-line)] pt-4">
            {tags.map((t) => (
              <span
                key={t}
                className="mk-mono rounded border border-[var(--mk-line)] px-2 py-1 text-[10px] tracking-wide text-[var(--mk-ink-soft)]"
              >
                {t}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Spec strip — hero bullets as a mono fact row

function SpecStrip({ m }: { m: M }) {
  return (
    <section className="border-b border-[var(--mk-line)] bg-[var(--mk-bg-soft)]">
      <div
        className={`${CONTAINER} grid grid-cols-1 divide-y divide-[var(--mk-line)] lg:grid-cols-4 lg:divide-x lg:divide-y-0`}
      >
        {m.hero.bullets.map((b, i) => (
          <div
            key={b}
            className="flex items-start gap-3 py-5 lg:px-6 lg:first:pl-0 lg:last:pr-0"
          >
            <span className="mk-mono mt-px text-[11px] font-medium text-[var(--mk-accent-ink)]">
              {String(i + 1).padStart(2, '0')}
            </span>
            <span className="text-[13px] leading-snug text-[var(--mk-ink-soft)]">{b}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Pain compare (old mrrj vs Salon OS)

function PainSection({ m, isZh }: { m: M; isZh: boolean }) {
  return (
    <section className="border-b border-[var(--mk-line)]">
      <div className={`${CONTAINER} py-20 md:py-28`}>
        <SectionHead eyebrow={m.pain.sub} title={m.pain.title} />
        <div className="mt-12 grid overflow-hidden rounded-xl border border-[var(--mk-line)] md:grid-cols-2">
          {/* OLD */}
          <div className="bg-[var(--mk-bg-soft)] p-7 md:p-9">
            <span className="mk-mono text-[11px] uppercase tracking-[0.18em] text-[var(--mk-muted)]">
              {isZh ? '现状' : 'Today'}
            </span>
            <h3 className="mt-2 text-lg font-semibold text-[var(--mk-ink-soft)]">
              {m.pain.oldCol.title}
            </h3>
            <ul className="mt-6 space-y-3.5">
              {m.pain.oldCol.bullets.map((b) => (
                <li
                  key={b}
                  className="flex items-start gap-3 text-sm leading-snug text-[var(--mk-muted)]"
                >
                  <Minus className="mt-0.5 size-4 shrink-0 text-neutral-400" strokeWidth={2} />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </div>
          {/* NEW */}
          <div className="border-t border-[var(--mk-line)] bg-white p-7 md:border-l md:border-t-0 md:p-9">
            <span className="mk-mono text-[11px] uppercase tracking-[0.18em] text-[var(--mk-accent-ink)]">
              Salon OS
            </span>
            <h3 className="mt-2 text-lg font-semibold text-[var(--mk-ink)]">
              {m.pain.newCol.title}
            </h3>
            <ul className="mt-6 space-y-3.5">
              {m.pain.newCol.bullets.map((b) => (
                <li
                  key={b}
                  className="flex items-start gap-3 text-sm leading-snug text-[var(--mk-ink-soft)]"
                >
                  <Check
                    className="mt-0.5 size-4 shrink-0 text-[var(--mk-accent-ink)]"
                    strokeWidth={2.25}
                  />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 6 core features — hairline spec grid

function FeaturesSection({ m }: { m: M }) {
  return (
    <section id="features" className="border-b border-[var(--mk-line)] bg-[var(--mk-bg-soft)]">
      <div className={`${CONTAINER} py-20 md:py-28`}>
        <SectionHead eyebrow={m.nav.features} title={m.features.title} sub={m.features.sub} />
        <div className="mt-12 grid grid-cols-1 overflow-hidden rounded-xl border-l border-t border-[var(--mk-line)] bg-white sm:grid-cols-2 lg:grid-cols-3">
          {m.features.items.map((item, idx) => {
            const Icon = FEATURE_ICONS[idx] ?? CreditCard;
            return (
              <div
                key={item.title}
                className="border-b border-r border-[var(--mk-line)] p-7"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex size-10 items-center justify-center rounded-lg border border-[var(--mk-line)] text-[var(--mk-ink)]">
                    <Icon className="size-5" strokeWidth={1.6} />
                  </span>
                  <span className="mk-mono text-[12px] text-[var(--mk-muted)]">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                </div>
                <h3 className="mt-5 text-base font-semibold tracking-tight text-[var(--mk-ink)]">
                  {item.title}
                </h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-[var(--mk-muted)]">
                  {item.body}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Pricing

function PricingSection({ m, waLink }: { m: M; waLink: string }) {
  return (
    <section id="pricing" className="border-b border-[var(--mk-line)]">
      <div className={`${CONTAINER} py-20 md:py-28`}>
        <SectionHead eyebrow={m.nav.pricing} title={m.pricing.title} sub={m.pricing.sub} />
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-[var(--mk-muted)]">
          <span className="mk-mono inline-flex items-center rounded-md border border-[var(--mk-accent-line)] bg-[var(--mk-accent-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--mk-accent-ink)]">
            {m.pricing.promo}
          </span>
          <span>{m.pricing.annualNote}</span>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          {m.pricing.tiers.map((tier) => (
            <div
              key={tier.id}
              className={
                'relative flex flex-col rounded-xl bg-white ' +
                (tier.highlight
                  ? 'border-2 border-[var(--mk-ink)] shadow-[0_24px_48px_-28px_rgba(10,10,10,0.25)]'
                  : 'border border-[var(--mk-line)]')
              }
            >
              {tier.badge ? (
                <span className="mk-mono absolute -top-3 left-7 rounded-md bg-[var(--mk-ink)] px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-white">
                  {tier.badge}
                </span>
              ) : null}
              <div className="p-7">
                <h3 className="text-lg font-semibold tracking-tight text-[var(--mk-ink)]">
                  {tier.name}
                </h3>
                <p className="mt-1 text-[13px] text-[var(--mk-muted)]">{tier.blurb}</p>
                <p className="mt-6 flex items-baseline gap-1.5">
                  <span className="mk-mono mk-tnum text-[2.5rem] font-semibold leading-none tracking-tight text-[var(--mk-ink)]">
                    {tier.priceMonthly}
                  </span>
                  <span className="text-[13px] text-[var(--mk-muted)]">{tier.unit}</span>
                </p>
              </div>
              <div className="h-px bg-[var(--mk-line)]" />
              <ul className="flex-1 space-y-3 p-7">
                {tier.features.map((f) => (
                  <li
                    key={f}
                    className="flex items-start gap-2.5 text-[13.5px] leading-snug text-[var(--mk-ink-soft)]"
                  >
                    <Check
                      className="mt-0.5 size-4 shrink-0 text-[var(--mk-accent-ink)]"
                      strokeWidth={2.25}
                    />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <div className="p-7 pt-0">
                <a
                  href={waLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={
                    'inline-flex h-11 w-full items-center justify-center gap-2 rounded-md text-sm font-medium transition-colors ' +
                    (tier.highlight
                      ? 'bg-[var(--mk-ink)] text-white hover:bg-neutral-800'
                      : 'border border-[var(--mk-line-strong)] text-[var(--mk-ink)] hover:bg-[var(--mk-bg-soft)]')
                  }
                >
                  <MessageCircle className="size-4" strokeWidth={1.75} />
                  {tier.cta}
                </a>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-6 text-[12.5px] leading-relaxed text-[var(--mk-muted)]">
          {m.pricing.addonNote}
        </p>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Competitor compare

function CompareSection({ m }: { m: M }) {
  const renderCell = (val: string) => {
    if (val === 'yes')
      return <span className="font-semibold text-[var(--mk-accent-ink)]">{m.compare.yes}</span>;
    if (val === 'no') return <span className="text-neutral-300">{m.compare.no}</span>;
    if (val === 'partial') return <span className="text-[var(--mk-muted)]">±</span>;
    return <span className="mk-mono mk-tnum text-[13px] text-[var(--mk-ink-soft)]">{val}</span>;
  };

  const HEAD = 'mk-mono px-4 py-3.5 text-[11px] font-medium uppercase tracking-wider text-[var(--mk-muted)]';

  return (
    <section id="compare" className="border-b border-[var(--mk-line)] bg-[var(--mk-bg-soft)]">
      <div className={`${CONTAINER} py-20 md:py-28`}>
        <SectionHead eyebrow={m.nav.compare} title={m.compare.title} sub={m.compare.sub} />
        <div className="mt-10 overflow-x-auto rounded-xl border border-[var(--mk-line)] bg-white">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--mk-line)] text-left">
                <th className={HEAD}>{m.compare.columns.brand}</th>
                <th className={HEAD}>{m.compare.columns.starter}</th>
                <th className={HEAD}>{m.compare.columns.mid}</th>
                <th className={HEAD}>{m.compare.columns.high}</th>
                <th className={`${HEAD} text-center`}>{m.compare.columns.sgCompliance}</th>
                <th className={`${HEAD} text-center`}>{m.compare.columns.cn}</th>
                <th className={`${HEAD} text-center`}>{m.compare.columns.sgSupport}</th>
                <th className={`${HEAD} text-center`}>{m.compare.columns.multistore}</th>
              </tr>
            </thead>
            <tbody>
              {m.compare.rows.map((row: CompetitorRow, idx) => {
                const isUs = idx === 0;
                return (
                  <tr
                    key={row.name}
                    className={
                      'border-b border-[var(--mk-line)] last:border-b-0 ' +
                      (isUs ? 'bg-[var(--mk-accent-soft)]' : '')
                    }
                  >
                    <td
                      className={
                        'px-4 py-3.5 ' +
                        (isUs
                          ? 'font-semibold text-[var(--mk-ink)]'
                          : 'text-[var(--mk-ink-soft)]')
                      }
                    >
                      {row.name}
                    </td>
                    <td className="mk-mono mk-tnum px-4 py-3.5 text-[13px] text-[var(--mk-ink-soft)]">
                      {row.starter}
                    </td>
                    <td className="mk-mono mk-tnum px-4 py-3.5 text-[13px] text-[var(--mk-ink-soft)]">
                      {row.mid}
                    </td>
                    <td className="mk-mono mk-tnum px-4 py-3.5 text-[13px] text-[var(--mk-ink-soft)]">
                      {row.high}
                    </td>
                    <td className="px-4 py-3.5 text-center">{renderCell(row.sgCompliance)}</td>
                    <td className="px-4 py-3.5 text-center">{renderCell(row.cn)}</td>
                    <td className="px-4 py-3.5 text-center">{renderCell(row.sgSupport)}</td>
                    <td className="px-4 py-3.5 text-center">{renderCell(row.multistore)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-[12.5px] leading-relaxed text-[var(--mk-muted)]">{m.compare.note}</p>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Case study — stat grid

function CaseStudySection({ m }: { m: M }) {
  return (
    <section className="border-b border-[var(--mk-line)]">
      <div className={`${CONTAINER} py-20 md:py-28`}>
        <SectionHead eyebrow={m.caseStudy.eyebrow} title={m.caseStudy.title} sub={m.caseStudy.body} />
        <div className="mt-12 grid grid-cols-1 overflow-hidden rounded-xl border-l border-t border-[var(--mk-line)] sm:grid-cols-2 lg:grid-cols-4">
          {m.caseStudy.metrics.map((metric) => (
            <div key={metric.label} className="border-b border-r border-[var(--mk-line)] p-6">
              <p className="mk-mono text-[11px] uppercase tracking-wider text-[var(--mk-muted)]">
                {metric.label}
              </p>
              <p className="mk-mono mk-tnum mt-4 text-[2rem] font-semibold leading-none tracking-tight text-[var(--mk-ink)]">
                {metric.after}
              </p>
              <p className="mk-mono mk-tnum mt-2 text-[12px] text-neutral-400 line-through">
                {metric.before}
              </p>
            </div>
          ))}
        </div>
        <p className="mt-6 text-[12.5px] leading-relaxed text-[var(--mk-muted)]">
          {m.caseStudy.disclaimer}
        </p>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// FAQ

function FaqSection({ m }: { m: M }) {
  return (
    <section id="faq" className="border-b border-[var(--mk-line)] bg-[var(--mk-bg-soft)]">
      <div className={`${CONTAINER} py-20 md:py-28`}>
        <SectionHead eyebrow={m.nav.faq} title={m.faq.title} sub={m.faq.sub} />
        <div className="mt-10 overflow-hidden rounded-xl border border-[var(--mk-line)] bg-white">
          {m.faq.items.map((item) => (
            <details key={item.q} className="group border-b border-[var(--mk-line)] last:border-b-0">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 text-[15px] font-medium text-[var(--mk-ink)] transition-colors hover:bg-[var(--mk-bg-soft)]">
                <span>{item.q}</span>
                <span className="mk-mono shrink-0 text-xl leading-none text-[var(--mk-muted)] transition-transform duration-200 group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="px-6 pb-5 text-[14px] leading-relaxed text-[var(--mk-muted)]">
                {item.a}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Final CTA — solid ink band

function FinalCta({ m, waLink }: { m: M; waLink: string }) {
  return (
    <section className="bg-[var(--mk-ink)] text-white">
      <div className={`${CONTAINER} py-20 text-center md:py-28`}>
        <h2 className="mx-auto max-w-2xl text-balance text-3xl font-semibold tracking-tight md:text-[2.5rem] md:leading-[1.1]">
          {m.cta.title}
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-white/65">
          {m.cta.body}
        </p>
        <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
          <a
            href={waLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-white px-5 text-sm font-medium text-neutral-950 transition-colors hover:bg-neutral-200"
          >
            <MessageCircle className="size-4" strokeWidth={1.75} />
            {m.cta.primary}
          </a>
          <a
            href="#pricing"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-white/25 px-5 text-sm font-medium text-white transition-colors hover:bg-white/10"
          >
            {m.cta.secondary}
          </a>
        </div>
        <p className="mk-mono mt-7 text-[12px] tracking-wider text-white/45">{WHATSAPP_NUMBER}</p>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Footer

function Footer({ m }: { m: M }) {
  return (
    <footer className="bg-white">
      <div
        className={`${CONTAINER} flex flex-col gap-6 py-12 md:flex-row md:items-center md:justify-between`}
      >
        <div className="flex items-center gap-3">
          <Mark />
          <div>
            <p className="text-sm font-medium text-[var(--mk-ink)]">{m.footer.tagline}</p>
            <p className="mk-mono mt-0.5 text-[12px] text-[var(--mk-muted)]">{m.footer.contact}</p>
          </div>
        </div>
        <p className="mk-mono text-[12px] text-[var(--mk-muted)]">{m.footer.rights}</p>
      </div>
      <div className="border-t border-[var(--mk-line)]">
        <p className={`${CONTAINER} py-5 text-[11.5px] leading-relaxed text-[var(--mk-muted)]`}>
          {m.footer.progressNote}
        </p>
      </div>
    </footer>
  );
}
