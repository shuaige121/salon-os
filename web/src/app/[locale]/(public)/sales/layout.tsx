import type { Metadata } from 'next';
import Script from 'next/script';
import { pickMessages, WHATSAPP_NUMBER } from './_messages';

/**
 * /sales — public marketing landing page (no auth, no app shell).
 *
 * SEO surface area lives here:
 *   - generateMetadata: title / description / keywords / OG / Twitter /
 *     canonical / hreflang alternates / robots
 *   - Schema.org JSON-LD (SoftwareApplication + LocalBusiness +
 *     Organization + FAQPage) injected via next/script
 *
 * Why a separate layout (instead of reusing `(public)/c/layout.tsx`):
 *   - The customer self-service shell uses `max-w-xl` mobile-first.
 *   - Marketing wants full-bleed sections + responsive grid up to lg.
 */

const SITE_ORIGIN = 'https://sales.salonosg.com';
const OG_IMAGE_PATH = '/sales/og.png'; // 1200x630 placeholder in web/public/sales/

type Props = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const m = pickMessages(locale);
  const path = `/${locale}/sales`;
  const url = `${SITE_ORIGIN}${path}`;

  return {
    metadataBase: new URL(SITE_ORIGIN),
    title: m.meta.title,
    description: m.meta.description,
    keywords: m.meta.keywords,
    applicationName: 'Salon OS',
    authors: [{ name: 'Joe', url: SITE_ORIGIN }],
    creator: 'Joe',
    publisher: 'Salon OS',
    category: 'business software',
    alternates: {
      canonical: url,
      languages: {
        'zh-CN': `${SITE_ORIGIN}/zh-CN/sales`,
        en: `${SITE_ORIGIN}/en/sales`,
        'x-default': `${SITE_ORIGIN}/zh-CN/sales`
      }
    },
    openGraph: {
      title: m.meta.title,
      description: m.meta.description,
      type: 'website',
      url,
      siteName: 'Salon OS',
      locale: locale === 'en' ? 'en_SG' : 'zh_SG',
      alternateLocale: locale === 'en' ? 'zh_SG' : 'en_SG',
      images: [
        {
          url: OG_IMAGE_PATH,
          width: 1200,
          height: 630,
          alt: m.meta.ogAlt,
          type: 'image/png'
        }
      ]
    },
    twitter: {
      card: 'summary_large_image',
      title: m.meta.title,
      description: m.meta.description,
      images: [OG_IMAGE_PATH]
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-snippet': -1,
        'max-image-preview': 'large',
        'max-video-preview': -1
      }
    },
    icons: {
      icon: [
        { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        { url: '/icon.svg', type: 'image/svg+xml' }
      ],
      apple: '/apple-touch-icon.png'
    }
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Schema.org JSON-LD builders. Kept inline (no external deps).

function buildJsonLd(locale: string) {
  const m = pickMessages(locale);
  const url = `${SITE_ORIGIN}/${locale}/sales`;
  const inLang = locale === 'en' ? 'en-SG' : 'zh-Hans-SG';

  const organization = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${SITE_ORIGIN}#organization`,
    name: 'Salon OS',
    url: SITE_ORIGIN,
    logo: `${SITE_ORIGIN}/icon-512.png`,
    sameAs: [SITE_ORIGIN],
    founder: { '@type': 'Person', name: 'Joe' },
    contactPoint: [
      {
        '@type': 'ContactPoint',
        telephone: WHATSAPP_NUMBER,
        contactType: 'sales',
        areaServed: 'SG',
        availableLanguage: ['zh-Hans', 'en']
      }
    ]
  };

  const localBusiness = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    '@id': `${SITE_ORIGIN}#localbusiness`,
    name: 'Salon OS',
    description: m.meta.description,
    url,
    telephone: WHATSAPP_NUMBER,
    image: `${SITE_ORIGIN}${OG_IMAGE_PATH}`,
    priceRange: 'S$88 - S$1500/mo',
    address: {
      '@type': 'PostalAddress',
      addressCountry: 'SG',
      addressLocality: 'Singapore'
    },
    areaServed: { '@type': 'Country', name: 'Singapore' }
  };

  const softwareApplication = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    '@id': `${SITE_ORIGIN}#software`,
    name: 'Salon OS',
    description: m.meta.description,
    applicationCategory: 'BusinessApplication',
    applicationSubCategory: 'Salon POS / Salon Management',
    operatingSystem: 'Web, iOS PWA, Android PWA',
    url,
    inLanguage: ['zh-Hans-SG', 'en-SG'],
    image: `${SITE_ORIGIN}${OG_IMAGE_PATH}`,
    creator: { '@id': `${SITE_ORIGIN}#organization` },
    publisher: { '@id': `${SITE_ORIGIN}#organization` },
    offers: [
      {
        '@type': 'Offer',
        name: 'Lite',
        price: '88',
        priceCurrency: 'SGD',
        priceValidUntil: '2026-12-31',
        availability: 'https://schema.org/InStock',
        url
      },
      {
        '@type': 'Offer',
        name: 'Pro',
        price: '248',
        priceCurrency: 'SGD',
        priceValidUntil: '2026-12-31',
        availability: 'https://schema.org/InStock',
        url
      },
      {
        '@type': 'Offer',
        name: 'Chain',
        price: '588',
        priceCurrency: 'SGD',
        priceSpecification: {
          '@type': 'PriceSpecification',
          minPrice: '588',
          priceCurrency: 'SGD'
        },
        availability: 'https://schema.org/InStock',
        url
      }
    ]
  };

  const faqPage = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': `${url}#faq`,
    inLanguage: inLang,
    mainEntity: m.faq.items.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a
      }
    }))
  };

  return [organization, localBusiness, softwareApplication, faqPage];
}

export default async function SalesLayout({ children, params }: Props) {
  const { locale } = await params;
  const jsonLd = buildJsonLd(locale);

  return (
    <div
      className="min-h-screen bg-background text-foreground antialiased"
      data-surface="public"
      data-page="sales"
    >
      {jsonLd.map((node, idx) => (
        <Script
          key={(node as { '@type': string })['@type']}
          id={`ld-json-sales-${idx}`}
          type="application/ld+json"
          strategy="beforeInteractive"
          // next/script `dangerouslySetInnerHTML` is the documented way to embed
          // structured data; safe here — JSON.stringify of trusted object.
          dangerouslySetInnerHTML={{ __html: JSON.stringify(node) }}
        />
      ))}
      {children}
    </div>
  );
}
