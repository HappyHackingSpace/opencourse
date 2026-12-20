"use client";
import Link from "next/link";
import { useI18n } from "@/i18n/client";
import type { Settings } from "@/lib/site";
import { HhsMark } from "./hhs-mark";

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
          <a
            href="https://happyhacking.space"
            className="group -my-2 inline-flex min-h-11 items-center gap-2.5 rounded-lg text-white/60 hover:text-white"
          >
            <HhsMark className="h-9 w-[42px] shrink-0 text-black transition-transform group-hover:-rotate-6 motion-reduce:transition-none" />
            <span aria-hidden="true" className="h-5 w-px -skew-x-[21deg] bg-current opacity-50" />
            <span>
              {t.footer.builtBy.before}
              <span className="text-white/80 underline decoration-white/30 underline-offset-2 group-hover:text-white group-hover:decoration-white/70">
                Happy Hacking Space
              </span>
              {t.footer.builtBy.after}
            </span>
          </a>
        </div>
      </div>
    </footer>
  );
}
