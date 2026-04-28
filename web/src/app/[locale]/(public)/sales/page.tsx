import Link from 'next/link';
import {
  ArrowRight,
  BadgeCheck,
  Banknote,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Globe2,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Users
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import {
  pickMessages,
  WHATSAPP_LINK_INTRO_EN,
  WHATSAPP_LINK_INTRO_ZH,
  WHATSAPP_NUMBER,
  type CompetitorRow
} from './_messages';

/**
 * /sales — Salon OS marketing landing page.
 *
 * Sections (top to bottom):
 *   1. Sticky top nav with WhatsApp CTA
 *   2. Hero
 *   3. Pain comparison (mrrj vs Salon OS)
 *   4. 6 core features
 *   5. Pricing 3-tier
 *   6. Competitor compare table
 *   7. Anonymised case study
 *   8. FAQ (10 items)
 *   9. Final WhatsApp CTA
 *  10. Footer with progress disclaimer
 *
 * Source of truth for copy: ./_messages.ts (do NOT touch /messages/*.json).
 * Source of truth for claims: ../../../../../../docs/sales/STRATEGY.md +
 * docs/PROGRESS.md (no claims about features still flagged ⏸).
 */

const FEATURE_ICONS = [
  Banknote, // POS
  Users, // Members
  CalendarClock, // Staff & attendance
  ClipboardList, // Reports
  ShieldCheck, // Compliance
  MessageCircle // WhatsApp
];

type PageProps = { params: Promise<{ locale: string }> };

export default async function SalesPage({ params }: PageProps) {
  const { locale } = await params;
  const m = pickMessages(locale);
  const waLink = locale === 'en' ? WHATSAPP_LINK_INTRO_EN : WHATSAPP_LINK_INTRO_ZH;

  return (
    <main className="flex flex-col">
      <TopNav m={m} waLink={waLink} />
      <Hero m={m} waLink={waLink} />
      <PainSection m={m} />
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
// Top nav

function TopNav({
  m,
  waLink
}: {
  m: ReturnType<typeof pickMessages>;
  waLink: string;
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        <Link href="#top" className="flex items-center gap-2">
          <span className="inline-flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Sparkles className="size-4" />
          </span>
          <span className="font-display text-lg italic">Salon OS</span>
        </Link>
        <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
          <a href="#features" className="hover:text-foreground">
            {m.nav.features}
          </a>
          <a href="#pricing" className="hover:text-foreground">
            {m.nav.pricing}
          </a>
          <a href="#compare" className="hover:text-foreground">
            {m.nav.compare}
          </a>
          <a href="#faq" className="hover:text-foreground">
            {m.nav.faq}
          </a>
        </nav>
        <Button asChild size="sm">
          <a href={waLink} target="_blank" rel="noopener noreferrer">
            <MessageCircle className="size-4" />
            {m.nav.cta}
          </a>
        </Button>
      </div>
    </header>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Hero

function Hero({
  m,
  waLink
}: {
  m: ReturnType<typeof pickMessages>;
  waLink: string;
}) {
  return (
    <section
      id="top"
      className="relative overflow-hidden border-b border-border/60 bg-gradient-to-b from-background via-background to-secondary/40"
    >
      <div className="mx-auto flex max-w-6xl flex-col items-start gap-10 px-4 py-16 md:py-24 lg:flex-row lg:items-center">
        <div className="flex-1 space-y-6">
          <Badge variant="outline" className="rounded-full px-3 py-1 text-xs">
            <BadgeCheck className="mr-1 size-3.5" /> {m.hero.eyebrow}
          </Badge>
          <h1 className="font-display text-4xl leading-tight italic text-foreground md:text-5xl lg:text-6xl">
            {m.hero.title}
            <span className="mt-2 block text-base font-sans not-italic text-muted-foreground md:text-lg">
              {m.hero.titleAccent}
            </span>
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-muted-foreground md:text-lg">
            {m.hero.sub}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild size="lg">
              <a href={waLink} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="size-4" />
                {m.hero.cta}
                <ArrowRight className="size-4" />
              </a>
            </Button>
            <Button asChild variant="outline" size="lg">
              <a href="#pricing">{m.hero.secondary}</a>
            </Button>
          </div>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <BadgeCheck className="size-4 text-primary" />
            {m.hero.proof}
          </p>
        </div>

        <div className="grid w-full max-w-md flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
          {m.hero.bullets.map((b) => (
            <Card key={b} className="border-border/70 bg-card/70">
              <CardContent className="flex items-start gap-3 p-4">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-primary" />
                <span className="text-sm leading-snug">{b}</span>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Pain compare (old mrrj vs Salon OS)

function PainSection({ m }: { m: ReturnType<typeof pickMessages> }) {
  return (
    <section className="border-b border-border/60 bg-background py-16 md:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <SectionHeader title={m.pain.title} sub={m.pain.sub} />
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <Card className="border-border/60 bg-muted/40">
            <CardContent className="space-y-4 p-6">
              <div className="flex items-center gap-2">
                <span className="inline-flex size-7 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  <Globe2 className="size-4" />
                </span>
                <h3 className="text-base font-semibold text-muted-foreground line-through">
                  {m.pain.oldCol.title}
                </h3>
              </div>
              <ul className="space-y-2 text-sm text-muted-foreground">
                {m.pain.oldCol.bullets.map((b) => (
                  <li key={b} className="flex items-start gap-2">
                    <span className="mt-1 inline-block size-1.5 shrink-0 rounded-full bg-muted-foreground/60" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card className="border-primary/40 bg-card shadow-sm">
            <CardContent className="space-y-4 p-6">
              <div className="flex items-center gap-2">
                <span className="inline-flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Sparkles className="size-4" />
                </span>
                <h3 className="text-base font-semibold">{m.pain.newCol.title}</h3>
              </div>
              <ul className="space-y-2 text-sm">
                {m.pain.newCol.bullets.map((b) => (
                  <li key={b} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 6 core features

function FeaturesSection({ m }: { m: ReturnType<typeof pickMessages> }) {
  return (
    <section id="features" className="border-b border-border/60 bg-secondary/30 py-16 md:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <SectionHeader title={m.features.title} sub={m.features.sub} />
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {m.features.items.map((item, idx) => {
            const Icon = FEATURE_ICONS[idx] ?? Sparkles;
            return (
              <Card key={item.title} className="border-border/70 bg-card">
                <CardContent className="space-y-3 p-6">
                  <span className="inline-flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="size-5" />
                  </span>
                  <h3 className="text-lg font-semibold">{item.title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {item.body}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Pricing 3-tier

function PricingSection({
  m,
  waLink
}: {
  m: ReturnType<typeof pickMessages>;
  waLink: string;
}) {
  return (
    <section id="pricing" className="border-b border-border/60 bg-background py-16 md:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <SectionHeader title={m.pricing.title} sub={m.pricing.sub} />
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs text-muted-foreground">
          <Badge variant="outline" className="rounded-full">
            {m.pricing.promo}
          </Badge>
          <span>·</span>
          <span>{m.pricing.annualNote}</span>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {m.pricing.tiers.map((tier) => (
            <Card
              key={tier.id}
              className={
                tier.highlight
                  ? 'relative border-primary/60 bg-card shadow-md ring-1 ring-primary/30'
                  : 'border-border/70 bg-card'
              }
            >
              {tier.badge ? (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge className="rounded-full px-3 py-1">{tier.badge}</Badge>
                </div>
              ) : null}
              <CardContent className="flex flex-col gap-5 p-6">
                <div>
                  <h3 className="text-xl font-semibold">{tier.name}</h3>
                  <p className="text-sm text-muted-foreground">{tier.blurb}</p>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="font-display text-4xl italic text-foreground">
                    {tier.priceMonthly}
                  </span>
                  <span className="text-sm text-muted-foreground">{tier.unit}</span>
                </div>
                <Separator />
                <ul className="space-y-2 text-sm">
                  {tier.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  asChild
                  variant={tier.highlight ? 'default' : 'outline'}
                  className="mt-2"
                >
                  <a href={waLink} target="_blank" rel="noopener noreferrer">
                    <MessageCircle className="size-4" />
                    {tier.cta}
                  </a>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
        <p className="mt-6 text-center text-xs text-muted-foreground">
          {m.pricing.addonNote}
        </p>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Competitor compare

function CompareSection({ m }: { m: ReturnType<typeof pickMessages> }) {
  const renderCell = (val: string) => {
    if (val === 'yes') return <span className="text-primary">{m.compare.yes}</span>;
    if (val === 'no')
      return <span className="text-muted-foreground">{m.compare.no}</span>;
    if (val === 'partial')
      return <span className="text-muted-foreground">±</span>;
    return <span>{val}</span>;
  };

  return (
    <section id="compare" className="border-b border-border/60 bg-secondary/30 py-16 md:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <SectionHeader title={m.compare.title} sub={m.compare.sub} />
        <div className="mt-8 overflow-x-auto rounded-2xl border border-border/60 bg-card">
          <table className="min-w-[720px] w-full border-collapse text-sm">
            <thead>
              <tr className="bg-muted/50 text-left">
                <th className="p-3 font-semibold">{m.compare.columns.brand}</th>
                <th className="p-3 font-semibold">{m.compare.columns.starter}</th>
                <th className="p-3 font-semibold">{m.compare.columns.mid}</th>
                <th className="p-3 font-semibold">{m.compare.columns.high}</th>
                <th className="p-3 text-center font-semibold">
                  {m.compare.columns.sgCompliance}
                </th>
                <th className="p-3 text-center font-semibold">
                  {m.compare.columns.cn}
                </th>
                <th className="p-3 text-center font-semibold">
                  {m.compare.columns.sgSupport}
                </th>
                <th className="p-3 text-center font-semibold">
                  {m.compare.columns.multistore}
                </th>
              </tr>
            </thead>
            <tbody>
              {m.compare.rows.map((row: CompetitorRow, idx) => {
                const isUs = idx === 0;
                return (
                  <tr
                    key={row.name}
                    className={
                      isUs
                        ? 'border-t border-border/60 bg-primary/5 font-semibold'
                        : 'border-t border-border/60'
                    }
                  >
                    <td className="p-3">{row.name}</td>
                    <td className="p-3">{row.starter}</td>
                    <td className="p-3">{row.mid}</td>
                    <td className="p-3">{row.high}</td>
                    <td className="p-3 text-center">
                      {renderCell(row.sgCompliance)}
                    </td>
                    <td className="p-3 text-center">{renderCell(row.cn)}</td>
                    <td className="p-3 text-center">{renderCell(row.sgSupport)}</td>
                    <td className="p-3 text-center">{renderCell(row.multistore)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs text-muted-foreground">{m.compare.note}</p>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Case study

function CaseStudySection({ m }: { m: ReturnType<typeof pickMessages> }) {
  return (
    <section className="border-b border-border/60 bg-background py-16 md:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <Badge variant="outline" className="rounded-full">
          {m.caseStudy.eyebrow}
        </Badge>
        <h2 className="mt-3 font-display text-3xl italic md:text-4xl">
          {m.caseStudy.title}
        </h2>
        <p className="mt-3 max-w-3xl text-muted-foreground">{m.caseStudy.body}</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {m.caseStudy.metrics.map((metric) => (
            <Card key={metric.label} className="border-border/70 bg-card">
              <CardContent className="space-y-2 p-5">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">
                  {metric.label}
                </p>
                <div className="flex items-baseline gap-2">
                  <span className="text-sm text-muted-foreground line-through">
                    {metric.before}
                  </span>
                  <ArrowRight className="size-4 text-muted-foreground" />
                </div>
                <p className="font-display text-2xl italic text-primary">
                  {metric.after}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
        <p className="mt-6 text-xs text-muted-foreground">{m.caseStudy.disclaimer}</p>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// FAQ

function FaqSection({ m }: { m: ReturnType<typeof pickMessages> }) {
  return (
    <section id="faq" className="border-b border-border/60 bg-secondary/30 py-16 md:py-20">
      <div className="mx-auto max-w-4xl px-4">
        <SectionHeader title={m.faq.title} sub={m.faq.sub} />
        <div className="mt-8 space-y-3">
          {m.faq.items.map((item) => (
            <details
              key={item.q}
              className="group rounded-2xl border border-border/60 bg-card p-5 open:shadow-sm"
            >
              <summary className="flex cursor-pointer list-none items-start justify-between gap-4 text-base font-medium">
                <span>{item.q}</span>
                <span className="mt-0.5 text-muted-foreground transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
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
// Final CTA

function FinalCta({
  m,
  waLink
}: {
  m: ReturnType<typeof pickMessages>;
  waLink: string;
}) {
  return (
    <section className="bg-primary text-primary-foreground">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 px-4 py-16 text-center md:py-20">
        <h2 className="font-display text-3xl italic md:text-4xl">{m.cta.title}</h2>
        <p className="max-w-2xl text-base text-primary-foreground/85">
          {m.cta.body}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button
            asChild
            size="lg"
            variant="secondary"
            className="bg-background text-foreground hover:bg-background/90"
          >
            <a href={waLink} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="size-5" />
              {m.cta.primary}
            </a>
          </Button>
          <Button
            asChild
            size="lg"
            variant="outline"
            className="border-primary-foreground/40 bg-transparent text-primary-foreground hover:bg-primary-foreground/10"
          >
            <a href="#pricing">{m.cta.secondary}</a>
          </Button>
        </div>
        <p className="text-xs text-primary-foreground/70">{WHATSAPP_NUMBER}</p>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Footer

function Footer({ m }: { m: ReturnType<typeof pickMessages> }) {
  return (
    <footer className="bg-background py-10">
      <div className="mx-auto flex max-w-6xl flex-col items-start gap-4 px-4 text-sm text-muted-foreground md:flex-row md:items-center md:justify-between">
        <div>
          <p className="font-display italic text-foreground">{m.footer.tagline}</p>
          <p>{m.footer.contact}</p>
        </div>
        <p className="text-xs">{m.footer.rights}</p>
      </div>
      <p className="mx-auto mt-4 max-w-6xl px-4 text-xs text-muted-foreground/80">
        {m.footer.progressNote}
      </p>
    </footer>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared

function SectionHeader({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="space-y-2 text-center">
      <h2 className="font-display text-3xl italic md:text-4xl">{title}</h2>
      <p className="text-sm text-muted-foreground md:text-base">{sub}</p>
    </div>
  );
}
