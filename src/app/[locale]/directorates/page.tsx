import type { Metadata } from "next";
import Link from "next/link";
import { getDictionary, resolveLocale } from "@/i18n";
import { isLocale } from "@/i18n/config";
import { listDirectorates } from "@/server/catalog";
import { CategoryIcon } from "@/components/site/icons";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: (await getDictionary(isLocale(locale) ? locale : "tr")).directorates.title };
}

export default async function DirectoratesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const dirs = await listDirectorates(locale);
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
      <h1 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">{t.directorates.title}</h1>
      <p className="mt-2 text-lg text-muted-foreground">{t.directorates.lead}</p>
      <ul className="mt-8 space-y-4">
        {dirs.map((d) => (
          <li key={d.code}>
            <Link
              href={`/${locale}/directorates/${d.code.toLowerCase()}`}
              className="lift relative grid gap-5 overflow-hidden rounded-3xl p-6 shadow-soft ring-1 ring-border/60 sm:p-8 md:grid-cols-[1fr_auto]"
              style={{ background: `linear-gradient(120deg, color-mix(in oklab, ${d.color ?? "var(--vine)"} 13%, white), white 70%)` }}
            >
              <span aria-hidden className="absolute inset-y-0 left-0 w-1.5" style={{ background: d.color ?? "var(--vine)" }} />
              <div>
                <h2 className="font-heading text-2xl font-bold">{d.name}</h2>
                <p className="mt-2 max-w-prose text-muted-foreground">{d.about}</p>
              </div>
              <ul className="flex flex-wrap gap-2 md:max-w-xs md:justify-end">
                {d.services.map((s) => (
                  <li key={s.title} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-sm font-medium ring-1 ring-border/70">
                    <CategoryIcon name={s.icon} className="size-4" style={{ color: d.color ?? "var(--vine)" }} /> {s.title}
                  </li>
                ))}
              </ul>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
