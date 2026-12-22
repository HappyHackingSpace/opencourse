import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, Clock, MapPin, Phone, Accessibility } from "lucide-react";
import { resolveLocale } from "@/i18n";
import { pick } from "@/i18n/config";
import { listCenters, listCourseCards } from "@/server/catalog";
import { CourseCard } from "@/components/site/course-card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { fmt } from "@/i18n/fmt";
import { CategoryIcon } from "@/components/site/icons";

async function find(code: string) {
  return (await listCenters()).find((c) => c.code.toLowerCase() === code.toLowerCase());
}

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const c = await find((await params).code);
  return { title: c?.name };
}

export default async function CenterPage({ params }: { params: Promise<{ locale: string; code: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const c = await find((await params).code);
  if (!c) notFound();
  const cards = await listCourseCards(locale, { center: c.code });
  const hasMap = c.lat != null && c.lng != null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <Link href={`/${locale}/centers`} className="inline-flex min-h-11 items-center gap-2 text-[0.95rem] font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> {t.centers.title}
      </Link>
      <header
        style={{ "--tone": c.theme.color } as React.CSSProperties}
        className="relative mt-4 overflow-hidden rounded-[2rem] bg-[var(--tone)] px-6 py-9 text-white sm:px-10 sm:py-12"
      >
        <span
          aria-hidden
          className="decor pointer-events-none absolute inset-0 bg-[radial-gradient(55%_90%_at_100%_0%,rgb(255_255_255/0.22),transparent_60%),repeating-linear-gradient(90deg,rgb(255_255_255/0.05)_0_1px,transparent_1px_44px)]"
        />
        <CategoryIcon name={c.theme.icon} className="decor pointer-events-none absolute -right-6 -bottom-10 size-56 text-white opacity-[0.14] sm:size-72" />
        <div className="relative">
          <span className="grid size-14 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/30">
            <CategoryIcon name={c.theme.icon} className="size-7" />
          </span>
          {c.directorate && (
            <Link href={`/${locale}/directorates/${c.directorate.code.toLowerCase()}`} className="mt-5 inline-block text-[0.95rem] font-medium text-white underline-offset-4 hover:underline">
              {pick(c.directorate, "name", locale)}
            </Link>
          )}
          <h1 className="mt-1 max-w-3xl font-heading text-4xl font-extrabold tracking-[-0.02em] text-balance sm:text-6xl">{c.name}</h1>
          <p className="mt-5 inline-flex rounded-full bg-white px-3 py-1 text-sm font-bold text-[var(--tone)]">
            {c.openCourses ? fmt(t.centers.activeCourses, { n: c.openCourses }) : t.centers.noActive}
          </p>
        </div>
      </header>
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
        <div>
          <dl className="space-y-2 text-lg">
            <div className="flex gap-2.5"><dt className="sr-only">{t.course.center}</dt><MapPin className="mt-1 size-5 shrink-0 text-muted-foreground" aria-hidden /><dd>{c.address ?? t.centers.addressPending}</dd></div>
            {c.openHours && <div className="flex gap-2.5"><dt className="sr-only">{t.centers.openHours}</dt><Clock className="mt-1 size-5 shrink-0 text-muted-foreground" aria-hidden /><dd>{c.openHours}</dd></div>}
            {c.accessibilityNote && <div className="flex gap-2.5"><dt className="sr-only">{t.centers.accessibility}</dt><Accessibility className="mt-1 size-5 shrink-0 text-muted-foreground" aria-hidden /><dd>{c.accessibilityNote}</dd></div>}
          </dl>
          {c.phone && (
            <a href={`tel:${c.phone}`} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "rounded-full mt-5 h-11 gap-2")}>
              <Phone className="size-4" aria-hidden /> {c.phone}
            </a>
          )}
        </div>
        <aside className="space-y-4">
          {hasMap && (
            <iframe
              title={`${t.course.map}: ${c.name}`}
              className="h-56 w-full rounded-2xl border"
              loading="lazy"
              src={`https://www.openstreetmap.org/export/embed.html?bbox=${c.lng! - 0.006},${c.lat! - 0.004},${c.lng! + 0.006},${c.lat! + 0.004}&layer=mapnik&marker=${c.lat},${c.lng}`}
            />
          )}
          {(c.services ?? []).length > 0 && (
            <div className="rounded-2xl p-5 ring-1 ring-border/60" style={{ background: `color-mix(in oklab, ${c.theme.color} 8%, white)` }}>
              <h2 className="font-semibold">{t.centers.services}</h2>
              <ul className="mt-2 space-y-1.5">
                {(c.services ?? []).map((s) => (
                  <li key={s} className="flex items-center gap-2"><Check className="size-4" style={{ color: c.theme.color }} aria-hidden /> {s}</li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
      <section className="mt-12" aria-labelledby="c-courses">
        <h2 id="c-courses" className="font-heading text-2xl font-bold tracking-tight">{t.centers.coursesHere}</h2>
        {cards.length ? (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((card) => <CourseCard key={card.key} card={card} t={t} locale={locale} />)}
          </div>
        ) : (
          <p className="mt-4 text-muted-foreground">{t.centers.noActive}</p>
        )}
      </section>
    </div>
  );
}
