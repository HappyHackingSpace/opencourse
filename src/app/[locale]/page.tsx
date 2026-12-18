import Link from "next/link";
import { CalendarDays, MapPin, Search } from "lucide-react";
import { resolveLocale } from "@/i18n";
import { getCounters, listAnnouncements, listCategories, listCourseCards, listDirectorates } from "@/server/catalog";
import { CourseCard } from "@/components/site/course-card";
import { CategoryIcon } from "@/components/site/icons";
import { dateLabel } from "@/components/site/labels";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";


export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const [counters, categories, cards, directorates, news] = await Promise.all([
    getCounters(),
    listCategories(locale),
    listCourseCards(locale, { openOnly: true }),
    listDirectorates(locale),
    listAnnouncements(locale, 3),
  ]);
  const open = cards.slice(0, 6);
  // One card per course in the hero preview, so the same course at two centers does not repeat.
  const preview = [...new Map(cards.map((c) => [c.courseId, c])).values()].slice(0, 3);
  const base = `/${locale}`;

  return (
    <>
      <section className="px-3 pt-4 sm:px-4">
        <div className="hero-glow relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] text-white">
          <div className="grid gap-10 px-5 pt-12 pb-8 sm:px-10 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-end lg:pb-10">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-medium text-white ring-1 ring-white/15">
                <span aria-hidden className="size-2 rounded-full bg-[#7ee08f]" />
                {t.home.free}
              </p>
              <h1 className="mt-5 max-w-3xl font-heading text-[2.6rem] leading-[1.02] font-extrabold tracking-[-0.03em] text-balance sm:text-6xl lg:text-7xl">
                {t.home.heroTitle}
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/80">{t.home.heroLead}</p>
            </div>

            {preview.length > 0 && (
              <ul className="decor hidden flex-col gap-2.5 lg:flex" aria-label={t.home.openNow}>
                {preview.map((c, i) => (
                  <li key={c.key} style={{ marginLeft: `${(2 - i) * 18}px` }}>
                    <Link
                      href={`${base}/courses/${c.courseId}`}
                      className="flex items-center gap-3 rounded-2xl bg-white/[0.08] p-3 ring-1 ring-white/15 backdrop-blur transition-colors hover:bg-white/[0.14]"
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl text-white" style={{ background: c.theme.color }}>
                        <CategoryIcon name={c.theme.icon} className="size-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{c.name}</span>
                        <span className="block truncate text-sm text-white/70">{c.center?.name}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-[#7ee08f]/15 px-2 py-0.5 text-xs font-semibold text-[#a6efb1]">
                        {t.course.status.open}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="px-3 pb-3 sm:px-4 sm:pb-4">
            <form
              action={`${base}/courses`}
              role="search"
              className="rounded-[1.5rem] bg-white p-4 text-basalt shadow-[0_24px_60px_-24px_rgba(0,0,0,0.55)] sm:p-5"
            >
              <p className="flex flex-wrap items-center gap-x-3 gap-y-3 font-heading text-2xl font-semibold tracking-tight sm:text-[1.9rem]">
                <label htmlFor="hero-age">{t.home.searchSentenceA}</label>
                <input
                  id="hero-age"
                  name="age"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={99}
                  placeholder={t.home.agePlaceholder}
                  className="h-14 w-24 rounded-2xl border-2 border-vine/30 bg-vine-wash px-3 text-center font-heading text-[1.75rem] font-bold text-vine-ink outline-none placeholder:text-vine/60 focus-visible:border-vine focus-visible:ring-4 focus-visible:ring-vine/25 sm:h-16 sm:w-28"
                />
                <span>{t.home.searchSentenceB}</span>
                <label htmlFor="hero-q">{t.home.searchSentenceC}</label>
                <input
                  id="hero-q"
                  name="q"
                  type="search"
                  placeholder={t.home.queryPlaceholder}
                  className="h-14 min-w-0 flex-1 basis-44 rounded-2xl border-2 border-input bg-background px-4 font-sans text-lg outline-none focus-visible:border-vine focus-visible:ring-4 focus-visible:ring-vine/25 sm:h-16"
                />
                <button
                  type="submit"
                  className={cn(buttonVariants({ size: "lg" }), "h-14 w-full gap-2 rounded-full px-7 font-sans text-lg sm:h-16 sm:w-auto")}
                >
                  <Search className="size-5" aria-hidden />
                  {t.home.search}
                </button>
              </p>
            </form>

            <dl className="flex flex-wrap gap-2 px-1 pt-4 pb-1 text-white/85 sm:px-2">
              {(
                [
                  [counters.courses, t.home.counters.courses],
                  [counters.centers, t.home.counters.centers],
                  [counters.trainees, t.home.counters.trainees],
                ] as const
              ).map(([n, label]) => (
                <div key={label} className="flex items-baseline gap-1.5 rounded-full bg-white/10 px-4 py-1.5 ring-1 ring-white/10">
                  <dt className="sr-only">{label}</dt>
                  <dd className="font-heading text-xl font-bold text-white">{n}</dd>
                  <span aria-hidden className="text-sm">{label}</span>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-16" aria-labelledby="cat-h">
        <h2 id="cat-h" className="font-heading text-3xl font-bold tracking-tight">
          {t.home.categories}
        </h2>
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {categories.map((c) => (
            <li key={c.slug}>
              <Link
                href={`${base}/courses?category=${c.slug}`}
                className="lift flex h-full min-h-24 flex-col justify-between gap-4 rounded-2xl bg-card p-4 font-semibold shadow-soft ring-1 ring-border/60 hover:ring-vine/40"
              >
                <span
                  className="grid size-12 place-items-center rounded-2xl text-white shadow-[inset_0_-2px_0_rgb(0_0_0/0.12)]"
                  style={{ background: c.color }}
                >
                  <CategoryIcon name={c.icon} className="size-6" />
                </span>
                <span className="text-[1.05rem] leading-tight">{c.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-20" aria-labelledby="open-h">
        <div className="flex items-end justify-between gap-4">
          <h2 id="open-h" className="font-heading text-3xl font-bold tracking-tight">
            {t.home.openNow}
          </h2>
          <Link href={`${base}/courses`} className="text-[0.95rem] font-semibold text-vine underline-offset-4 hover:underline">
            {t.home.seeAll}
          </Link>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {open.map((c) => (
            <CourseCard key={c.key} card={c} t={t} locale={locale} />
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-20" aria-labelledby="how-h">
        <h2 id="how-h" className="font-heading text-3xl font-bold tracking-tight">
          {t.home.howTitle}
        </h2>
        <ol className="relative mt-8 grid gap-4 sm:grid-cols-3">
          <span aria-hidden className="decor absolute top-7 right-[16%] left-[16%] hidden h-px bg-gradient-to-r from-vine/0 via-vine/40 to-vine/0 sm:block" />
          {t.home.how.map((s, i) => (
            <li key={s.t} className="relative rounded-2xl bg-card p-5 shadow-soft ring-1 ring-border/60 sm:text-center">
              <span className="grid size-14 place-items-center rounded-2xl bg-basalt font-heading text-xl font-bold text-white sm:mx-auto">
                {i + 1}
              </span>
              <p className="mt-4 text-lg font-semibold">{s.t}</p>
              <p className="mt-1.5 text-[0.95rem] leading-relaxed text-muted-foreground">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-20" aria-labelledby="dir-h">
        <h2 id="dir-h" className="font-heading text-3xl font-bold tracking-tight">
          {t.home.directorates}
        </h2>
        <ul className="mt-6 grid gap-4 md:grid-cols-3">
          {directorates.map((d) => (
            <li key={d.code}>
              <Link
                href={`${base}/directorates/${d.code.toLowerCase()}`}
                className="lift relative flex h-full flex-col overflow-hidden rounded-2xl bg-card p-6 shadow-soft ring-1 ring-border/60"
              >
                <span
                  aria-hidden
                  className="decor absolute -top-12 -right-12 size-36 rounded-full opacity-[0.14] blur-2xl"
                  style={{ background: d.color ?? "var(--vine)" }}
                />
                <span aria-hidden className="mb-4 h-1.5 w-10 rounded-full" style={{ background: d.color ?? "var(--vine)" }} />
                <span className="font-heading text-lg font-bold">{d.name}</span>
                <span className="mt-2 text-[0.95rem] text-muted-foreground">{d.about}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {news.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-20" aria-labelledby="news-h">
          <div className="flex items-end justify-between gap-4">
            <h2 id="news-h" className="font-heading text-3xl font-bold tracking-tight">
              {t.home.announcements}
            </h2>
            <Link href={`${base}/announcements`} className="text-[0.95rem] font-semibold text-vine underline-offset-4 hover:underline">
              {t.announcements.title}
            </Link>
          </div>
          <ul className="mt-6 divide-y overflow-hidden rounded-2xl bg-card shadow-soft ring-1 ring-border/60">
            {news.map((n) => (
              <li key={n.id} className="flex flex-col gap-1 p-5 sm:flex-row sm:gap-6">
                <span className="flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground sm:w-36">
                  <CalendarDays className="size-4" aria-hidden />
                  {dateLabel(locale, n.date)}
                </span>
                <div className="min-w-0">
                  <p className="font-semibold">
                    {n.title}
                    {n.kind === "event" && (
                      <span className="ml-2 rounded-full bg-grape-wash px-2 py-0.5 align-middle text-xs font-semibold text-grape">
                        {t.announcements.event}
                      </span>
                    )}
                  </p>
                  <p className="mt-1 line-clamp-2 text-[0.95rem] text-muted-foreground">{n.body}</p>
                  {n.location && (
                    <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
                      <MapPin className="size-3.5" aria-hidden /> {n.location}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
