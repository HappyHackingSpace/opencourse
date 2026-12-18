import type { Metadata } from "next";
import "../globals.css";
import { bodyFont, displayFont } from "../fonts";
import { getDictionary, resolveLocale } from "@/i18n";
import { isLocale, localeLabels, locales } from "@/i18n/config";
import { I18nProvider } from "@/i18n/client";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { headers } from "next/headers";
import { A11yBoot } from "@/components/site/a11y-menu";
import { Toaster } from "@/components/ui/sonner";
import { getSettings, logoSrc } from "@/lib/site";
import { needsSetup } from "@/server/setup";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getDictionary(isLocale(locale) ? locale : "tr");
  return {
    title: { default: t.meta.title, template: `%s | ${t.meta.title}` },
    description: t.meta.description,
    alternates: { languages: Object.fromEntries((await getSettings()).locales.map((l) => [localeLabels[l].htmlLang, `/${l}`])) },
  };
}

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  if (await needsSetup()) redirect("/setup");
  const { locale, t } = await resolveLocale(params);
  const settings = await getSettings();
  return (
    <html lang={localeLabels[locale].htmlLang} className={`${bodyFont.variable} ${displayFont.variable} h-full antialiased`}>
      <head>
        <A11yBoot nonce={(await headers()).get("x-nonce") ?? undefined} />
      </head>
      <body className="flex min-h-full flex-col">
        <I18nProvider locale={locale} t={t} locales={settings.locales}>
          <a
            href="#main"
            className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
          >
            {t.nav.skip}
          </a>
          <SiteHeader mainSiteUrl={settings.mainSiteUrl} logo={logoSrc(settings)} />
          <main id="main" className="flex-1">
            {children}
          </main>
          <SiteFooter settings={settings} />
          <Toaster position="top-center" richColors />
        </I18nProvider>
      </body>
    </html>
  );
}
