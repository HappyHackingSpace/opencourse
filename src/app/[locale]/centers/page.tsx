import type { Metadata } from "next";
import { getDictionary, resolveLocale } from "@/i18n";
import { isLocale, pick } from "@/i18n/config";
import { listCenters } from "@/server/catalog";
import { CenterCard } from "@/components/site/center-card";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: (await getDictionary(isLocale(locale) ? locale : "tr")).centers.title };
}

export default async function CentersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const centers = await listCenters();
  centers.sort((a, b) => b.openCourses - a.openCourses);
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
      <h1 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">{t.centers.title}</h1>
      <p className="mt-2 max-w-prose text-lg text-muted-foreground">{t.centers.lead}</p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {centers.map((c) => (
          <CenterCard
            key={c.id}
            t={t}
            locale={locale}
            c={{ ...c, directorateShort: c.directorate ? pick(c.directorate, "short", locale) : null }}
          />
        ))}
      </div>
    </div>
  );
}
