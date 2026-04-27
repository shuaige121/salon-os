import { notFound } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, setRequestLocale } from 'next-intl/server';
import { ServiceWorkerRegister } from '@/components/app/sw-register';
import { ThemeProvider } from '@/components/theme-provider';
import { Toaster } from '@/components/ui/sonner';
import { routing } from '@/i18n/routing';
import { AppProviders } from '@/app/providers';
import { SkinProvider } from '@/lib/themes/provider';
import { getServerSkinId } from '@/lib/themes/server';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

type Props = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!(routing.locales as readonly string[]).includes(locale)) notFound();
  setRequestLocale(locale);

  const messages = await getMessages();

  // Wave A · Pull the skin cookie server-side so the SkinProvider starts
  // with the same id already painted onto `<html data-skin>` by the root
  // layout. If no cookie is present both sides default to DEFAULT_SKIN_ID.
  const skinId = await getServerSkinId();

  return (
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="Asia/Singapore">
      <ThemeProvider
        attribute="class"
        defaultTheme="light"
        enableSystem
        disableTransitionOnChange
      >
        <SkinProvider initialSkinId={skinId}>
          <AppProviders>
            {children}
            <Toaster />
            <ServiceWorkerRegister />
          </AppProviders>
        </SkinProvider>
      </ThemeProvider>
    </NextIntlClientProvider>
  );
}
