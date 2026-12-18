"use client";
import Link from "next/link";
import { useI18n } from "@/i18n/client";
import type { Settings } from "@/lib/site";

export function SiteFooter({ settings }: { settings: Settings }) {
  const { locale, t } = useI18n();
  const info = [
    { href: `/${locale}/info/faq`, label: t.info.faq },
    { href: `/${locale}/info/terms`, label: t.info.terms },
    { href: `/${locale}/info/eligibility`, label: t.info.rules },
    { href: `/${locale}/info/privacy`, label: t.info.privacy },
    { href: `/${locale}/info/contact`, label: t.info.contact },
  ];
  return (
    <footer className="mt-20 bg-basalt text-white/80 no-print">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <p className="font-heading text-lg font-bold text-white">{t.brand.org}</p>
          <p className="mt-2 max-w-sm text-sm leading-relaxed">{t.footer.about}</p>
          {settings.contactPhone && <p className="mt-4 text-sm">{settings.contactPhone}</p>}
        </div>
        <nav aria-label={t.footer.info}>
          <p className="mb-3 text-sm font-semibold text-white">{t.footer.info}</p>
          <ul className="space-y-2 text-sm">
            {info.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="hover:text-white hover:underline">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="text-sm">
          <p className="mb-3 font-semibold text-white">{t.nav.courses}</p>
          <ul className="space-y-2">
            <li><Link href={`/${locale}/courses`} className="hover:text-white hover:underline">{t.nav.courses}</Link></li>
            <li><Link href={`/${locale}/my-applications`} className="hover:text-white hover:underline">{t.nav.myApplications}</Link></li>
            {settings.mainSiteUrl && <li><a href={settings.mainSiteUrl} className="hover:text-white hover:underline">{t.nav.mainSite}</a></li>}
            <li><Link href="/dashboard" className="hover:text-white hover:underline">{t.footer.staff}</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-4 text-xs text-white/60">
          <p>© {new Date().getFullYear()} {t.footer.rights}</p>
          <p className="inline-flex items-center gap-1.5">
            <svg width="1em" height="1em" viewBox="0 0 3 3" fill="currentColor" aria-hidden="true">
              <circle cx="1.5" cy="0.5" r="0.4" />
              <circle cx="2.5" cy="1.5" r="0.4" />
              <circle cx="0.5" cy="2.5" r="0.4" />
              <circle cx="1.5" cy="2.5" r="0.4" />
              <circle cx="2.5" cy="2.5" r="0.4" />
            </svg>
            <span>
              {t.footer.builtBy.before}
              <a
                href="https://happyhacking.space"
                className="text-white/80 underline decoration-white/30 underline-offset-2 hover:text-white hover:decoration-white/70"
              >
                Happy Hacking Space
              </a>
              {t.footer.builtBy.after}
            </span>
          </p>
        </div>
      </div>
    </footer>
  );
}
