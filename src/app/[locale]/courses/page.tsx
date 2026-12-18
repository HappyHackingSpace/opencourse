import type { Metadata } from "next";
import Link from "next/link";
import { LayoutGrid, List, SearchX } from "lucide-react";
import { resolveLocale, getDictionary } from "@/i18n";
import { isLocale } from "@/i18n/config";
import { fmt } from "@/i18n/fmt";
import { listCategories, listCenters, listCourseCards, listDirectorates } from "@/server/catalog";
import type { DayPart } from "@/domain/schedule";
import { CourseCard } from "@/components/site/course-card";
import { CategoryIcon } from "@/components/site/icons";
import { Filters, type FilterValues } from "@/components/site/filters";
import { cn } from "@/lib/utils";

type SP = Record<string, string | string[] | undefined>;
const arr = (v: string | string[] | undefined) => (v == null ? [] : Array.isArray(v) ? v : [v]).filter(Boolean);
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: (await getDictionary(isLocale(locale) ? locale : "tr")).nav.courses };
}

export default async function CoursesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<SP> }) {
  const { locale, t } = await resolveLocale(params);
  const sp = await searchParams;
  const v: FilterValues = {
    q: one(sp.q),
    age: one(sp.age),
    directorate: arr(sp.directorate),
    center: one(sp.center),
    category: one(sp.category),
    gender: one(sp.gender),
    dayparts: arr(sp.daypart),
    openOnly: one(sp.open) === "1",
    view: one(sp.view),
  };
  const age = v.age ? Number(v.age) : undefined;
  const [cards, categories, directorates, centers] = await Promise.all([
    listCourseCards(locale, {
      q: v.q,
      age: Number.isFinite(age) ? age : undefined,
      directorate: v.directorate,
      center: v.center,
      category: v.category,
      gender: v.gender === "K" || v.gender === "E" ? v.gender : undefined,
      dayparts: v.dayparts as DayPart[],
      openOnly: v.openOnly,
    }),
    listCategories(locale),
    listDirectorates(locale),
    listCenters(),
  ]);
  const list = v.view === "list";
  const activeCount =
    [v.q, v.age, v.center, v.gender].filter(Boolean).length + v.directorate.length + v.dayparts.length + (v.openOnly ? 1 : 0);

  const withParam = (patch: Record<string, string | undefined>) => {
    const qs = new URLSearchParams();
    for (const [k, val] of Object.entries(sp)) for (const x of arr(val)) qs.append(k, x);
    for (const [k, val] of Object.entries(patch)) {
      qs.delete(k);
      if (val) qs.set(k, val);
    }
    const s = qs.toString();
    return `/${locale}/kurslar${s ? `?${s}` : ""}`;
  };

  const activeCat = categories.find((c) => c.slug === v.category);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      {activeCat ? (
        <div
          style={{ "--tone": activeCat.color } as React.CSSProperties}
          className="relative flex items-center gap-5 overflow-hidden rounded-[1.75rem] bg-[var(--tone)] px-6 py-7 text-white sm:px-8"
        >
          <CategoryIcon name={activeCat.icon} className="decor pointer-events-none absolute -right-4 -bottom-8 size-44 opacity-[0.14]" />
          <span className="relative grid size-14 shrink-0 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/30">
            <CategoryIcon name={activeCat.icon} className="size-7" />
          </span>
          <div className="relative">
            <p className="text-sm font-medium text-white">{t.nav.courses}</p>
            <h1 className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">{activeCat.name}</h1>
          </div>
        </div>
      ) : (
        <h1 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">{t.nav.courses}</h1>
      )}

      <nav aria-label={t.filters.category} className="-mx-4 mt-6 overflow-x-auto px-4 pb-1">
        <ul className="flex gap-2">
          <li>
            <Link
              href={withParam({ category: undefined })}
              aria-current={!v.category ? "true" : undefined}
              className="inline-flex h-11 items-center rounded-full border bg-card px-4 font-medium whitespace-nowrap transition-colors hover:border-foreground/30 aria-[current]:border-basalt aria-[current]:bg-basalt aria-[current]:text-white"
            >
              {t.filters.all}
            </Link>
          </li>
          {categories.map((c) => (
            <li key={c.slug}>
              <Link
                href={withParam({ category: c.slug })}
                aria-current={v.category === c.slug ? "true" : undefined}
                style={{ "--tone": c.color } as React.CSSProperties}
                className="inline-flex h-11 items-center gap-2 rounded-full border bg-card px-4 font-medium whitespace-nowrap transition-colors hover:border-[var(--tone)] aria-[current]:border-[var(--tone)] aria-[current]:bg-[var(--tone)] aria-[current]:text-white"
              >
                <CategoryIcon name={c.icon} className="size-4 text-[var(--tone)] [[aria-current]_&]:text-white" />
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
        <Filters
          v={v}
          activeCount={activeCount}
          opts={{
            directorates: directorates.map((d) => ({ code: d.code, short: d.short })),
            centers: centers.map((c) => ({ code: c.code, name: c.name })),
          }}
        />
        <section aria-labelledby="results-h" className="min-w-0">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="results-h" className="text-[0.95rem] text-muted-foreground" aria-live="polite">
              {fmt(t.filters.results, { n: cards.length })}
            </h2>
            <div role="group" aria-label={t.filters.view} className="flex rounded-lg border bg-card p-0.5">
              <Link
                href={withParam({ view: undefined })}
                aria-current={!list ? "true" : undefined}
                className="grid size-10 place-items-center rounded-md text-muted-foreground aria-[current]:bg-muted aria-[current]:text-foreground"
                title={t.filters.grid}
              >
                <LayoutGrid className="size-4" aria-hidden />
                <span className="sr-only">{t.filters.grid}</span>
              </Link>
              <Link
                href={withParam({ view: "list" })}
                aria-current={list ? "true" : undefined}
                className="grid size-10 place-items-center rounded-md text-muted-foreground aria-[current]:bg-muted aria-[current]:text-foreground"
                title={t.filters.list}
              >
                <List className="size-4" aria-hidden />
                <span className="sr-only">{t.filters.list}</span>
              </Link>
            </div>
          </div>

          {cards.length === 0 ? (
            <div className="flex flex-col items-center rounded-2xl border border-dashed px-6 py-16 text-center">
              <SearchX className="size-8 text-muted-foreground" aria-hidden />
              <p className="mt-3 font-semibold">{t.filters.noResults}</p>
              <p className="mt-1 text-muted-foreground">{t.filters.noResultsHint}</p>
              <Link href={`/${locale}/courses`} className="mt-5 font-semibold text-vine underline-offset-4 hover:underline">
                {t.filters.clear}
              </Link>
            </div>
          ) : (
            <div className={cn("grid gap-4", list ? "grid-cols-1" : "sm:grid-cols-2")}>
              {cards.map((c) => (
                <CourseCard key={c.key} card={c} t={t} locale={locale} layout={list ? "list" : "grid"} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
