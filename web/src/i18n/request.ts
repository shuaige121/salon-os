import { getRequestConfig } from 'next-intl/server';
import { routing } from './routing';

function isSupported(value: unknown): value is (typeof routing.locales)[number] {
  return (
    typeof value === 'string' &&
    (routing.locales as readonly string[]).includes(value)
  );
}

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = isSupported(requested) ? requested : routing.defaultLocale;

  const messages = (await import(`../../messages/${locale}.json`)).default;
  return {
    locale,
    messages,
    timeZone: 'Asia/Singapore'
  };
});
