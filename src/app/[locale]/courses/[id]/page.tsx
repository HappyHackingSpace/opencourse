import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Award, Dices, ListChecks, MapPin, Navigation, Paperclip, Phone, PhoneCall, ShieldCheck } from "lucide-react";
import { resolveLocale } from "@/i18n";
import { isLocale } from "@/i18n/config";
import { fmt } from "@/i18n/fmt";
import { getCourseDetail, type PublicGroup } from "@/server/catalog";
import type { Dictionary } from "@/i18n/dictionaries/tr";
import type { Locale } from "@/i18n/config";
import { StatusPill } from "@/components/status-badge";
import { CategoryIcon } from "@/components/site/icons";
import { audienceLabel, dateLabel, scheduleLabel, stateLabel, stateTone } from "@/components/site/labels";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: { params: Promise<{ locale: string; id: string }> }): Promise<Metadata> {
  const { locale, id } = await params;
  const c = await getCourseDetail(Number(id), isLocale(locale) ? locale : "tr");
  return { title: c?.name };
}

function GroupAction({ g, t, locale }: { g: PublicGroup; t: Dictionary; locale: Locale }) {
  if (g.state === "open" || g.state === "waitlist")
    return (
      <Link
        href={`/${locale}/apply/${g.id}`}
        className={cn(
          buttonVariants({ size: "lg", variant: g.state === "open" ? "default" : "outline" }),
          "rounded-full h-11 w-full px-5 sm:w-auto",
          g.state === "waitlist" && "border-status-wait/50 bg-status-wait-wash text-status-wait",
        )}
      >
        {g.state === "open" ? t.course.apply : t.course.joinWaitlist}
      </Link>
    );
  return (
    <span aria-disabled="true" className={cn(buttonVariants({ size: "lg", variant: "outline" }), "rounded-full h-11 w-full cursor-not-allowed px-5 text-muted-foreground sm:w-auto")}>
      {g.state === "soon" ? t.course.soonBtn : t.course.closedBtn}
    </span>
  );
}

function seatsText(g: PublicGroup, t: Dictionary) {
  if (g.state === "open" && !g.lottery && g.capacity) return fmt(t.course.seatsLeft, { n: g.seatsLeft });
  if (g.state === "waitlist") return fmt(t.course.waitlistPos, { n: g.waitlist });
  return null;
}

export default async function CourseDetail({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ center?: string }>;
}) {
  const { locale, t } = await resolveLocale(params);
  const { id } = await params;
  const { center: merkez } = await searchParams;
  const c = await getCourseDetail(Number(id), locale);
  if (!c) notFound();
  const groups = [...c.groups].sort(
    (a, b) => Number(b.center?.code === merkez) - Number(a.center?.code === merkez) || (a.center?.name ?? "").localeCompare(b.center?.name ?? "", "tr"),
  );
  const term = groups[0];
  const instructors = [...new Set(groups.flatMap((g) => g.instructors))];
  const anyLottery = groups.some((g) => g.lottery);
  const multiCenter = new Set(groups.map((g) => g.center?.code)).size > 1;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <Link href={`/${locale}/courses`} className="inline-flex min-h-11 items-center gap-2 text-[0.95rem] font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> {t.course.back}
      </Link>

      <header
        style={{ "--tone": c.theme.color } as React.CSSProperties}
        className="relative mt-4 overflow-hidden rounded-[2rem] bg-[var(--tone)] px-6 py-9 text-white sm:px-10 sm:py-12"
      >
        <span
          aria-hidden
          className="decor pointer-events-none absolute inset-0 bg-[radial-gradient(60%_90%_at_100%_0%,rgb(255_255_255/0.22),transparent_60%),radial-gradient(40%_60%_at_0%_100%,rgb(0_0_0/0.18),transparent_60%)]"
        />
        <CategoryIcon name={c.theme.icon} className="decor pointer-events-none absolute -right-6 -bottom-10 size-56 text-white opacity-[0.13] sm:size-72" />
        <div className="relative">
          <span className="grid size-14 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/30">
            <CategoryIcon name={c.theme.icon} className="size-7 text-white" />
          </span>
          <p className="mt-5 flex flex-wrap items-center gap-2 text-[0.95rem] font-medium text-white">
            <Link href={`/${locale}/courses?category=${c.category.slug}`} className="underline-offset-4 hover:underline">{c.category.name}</Link>
            <span aria-hidden>/</span>
            <Link href={`/${locale}/directorates/${c.directorate.code.toLowerCase()}`} className="underline-offset-4 hover:underline">{c.directorate.name}</Link>
          </p>
          <h1 className="mt-2 max-w-3xl font-heading text-4xl font-extrabold tracking-[-0.02em] text-balance sm:text-6xl">{c.name}</h1>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <StatusPill tone={stateTone(c.state)}>{stateLabel(t, c.state)}</StatusPill>
            <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold text-[var(--tone)]">{t.course.free}</span>
            {term && (
              <span className="text-sm font-medium text-white">
                {term.termName}, {fmt(t.course.applyWindow, { from: dateLabel(locale, term.applyOpensAt), to: dateLabel(locale, term.applyClosesAt) })}
              </span>
            )}
          </div>
        </div>
      </header>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-10">
          {c.description && (
            <section aria-labelledby="about-h">
              <h2 id="about-h" className="font-heading text-xl font-bold">{t.course.description}</h2>
              <p className="mt-3 max-w-prose text-lg leading-relaxed">{c.description}</p>
            </section>
          )}

          <section id="gruplar" aria-labelledby="groups-h" className="scroll-mt-24">
            <h2 id="groups-h" className="font-heading text-xl font-bold">{t.course.groups}</h2>
            {anyLottery && (
              <p className="mt-3 flex gap-2 rounded-xl bg-grape-wash px-4 py-3 text-[0.95rem] text-grape">
                <Dices className="mt-0.5 size-4 shrink-0" aria-hidden /> {t.course.lotteryHint}
              </p>
            )}
            <ul className="mt-4 space-y-3">
              {groups.map((g) => (
                <li key={g.id} className={cn("rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-4 sm:p-5", g.center?.code === merkez && "border-vine/40")}>
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-heading text-lg font-bold">
                          {g.label ?? t.course.group}
                          {multiCenter && g.center && <span className="font-sans text-base font-normal text-muted-foreground">, {g.center.name}</span>}
                        </p>
                        <StatusPill tone={stateTone(g.state)}>{stateLabel(t, g.state)}</StatusPill>
                      </div>
                      <dl className="mt-2 grid gap-x-6 gap-y-1 text-[0.95rem] sm:grid-cols-2">
                        <div><dt className="inline text-muted-foreground">{t.course.days}: </dt><dd className="inline">{scheduleLabel(t, locale, g)}</dd></div>
                        <div><dt className="inline text-muted-foreground">{t.course.center}: </dt><dd className="inline">{g.center?.name ?? t.course.centerUnknown}</dd></div>
                        <div><dt className="inline text-muted-foreground">{t.course.age}: </dt><dd className="inline">{audienceLabel(t, g.ageMin, g.ageMax, g.gender)}</dd></div>
                        {seatsText(g, t) && (
                          <div><dt className="inline text-muted-foreground">{t.course.seats}: </dt><dd className="inline font-semibold">{seatsText(g, t)}</dd></div>
                        )}
                      </dl>
                      {g.state === "soon" && <p className="mt-2 text-sm text-muted-foreground">{t.course.soonNote}</p>}
                    </div>
                    <GroupAction g={g} t={t} locale={locale} />
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {(c.requirements || c.needs.health || c.needs.contact || c.needs.documents || c.certificateType) && (
            <section aria-labelledby="req-h" className="grid gap-4 sm:grid-cols-2">
              <h2 id="req-h" className="sr-only">{t.course.requirements}</h2>
              {(c.requirements || c.needs.health || c.needs.contact || c.needs.documents) && (
                <div className="rounded-2xl bg-limestone p-5">
                  <p className="flex items-center gap-2 font-semibold"><ListChecks className="size-4" aria-hidden /> {t.course.requirements}</p>
                  {c.requirements && <p className="mt-2">{c.requirements}</p>}
                  {c.needs.health && <p className="mt-2 flex gap-2 text-[0.95rem]"><ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />{t.course.healthNote}</p>}
                  {c.needs.contact && <p className="mt-2 flex gap-2 text-[0.95rem]"><PhoneCall className="mt-0.5 size-4 shrink-0" aria-hidden />{t.course.contactNote}</p>}
                  {c.needs.documents && (
                    <p className="mt-2 flex gap-2 text-[0.95rem]">
                      <Paperclip className="mt-0.5 size-4 shrink-0" aria-hidden />
                      <span>{t.course.documentsNote}{c.needs.documents.text && <> {c.needs.documents.text}</>}</span>
                    </p>
                  )}
                </div>
              )}
              {c.certificateType && (
                <div className="rounded-2xl bg-limestone p-5">
                  <p className="flex items-center gap-2 font-semibold"><Award className="size-4" aria-hidden /> {t.course.certificate}</p>
                  <p className="mt-2">{c.certificateType}</p>
                </div>
              )}
            </section>
          )}
        </div>

        <aside className="space-y-6">
          {term && (
            <div className="rounded-2xl border p-5 text-[0.95rem]">
              <p className="font-semibold">{t.course.term}</p>
              <p className="mt-1">{term.termName}</p>
              <p className="mt-2 text-muted-foreground">{fmt(t.course.classes, { from: dateLabel(locale, term.classesStart), to: dateLabel(locale, term.classesEnd) })}</p>
              <p className="text-muted-foreground">{fmt(t.course.applyDeadline, { date: dateLabel(locale, term.applyClosesAt) })}</p>
            </div>
          )}
          {instructors.length > 0 && (
            <div className="rounded-2xl border p-5">
              <p className="font-semibold">{instructors.length > 1 ? t.course.instructors : t.course.instructor}</p>
              <p className="mt-1">{instructors.join(", ")}</p>
            </div>
          )}
          {c.centers.map((ce) => (
            <div key={ce.id} className="overflow-hidden rounded-2xl border">
              {ce.lat != null && ce.lng != null && (
                <iframe
                  title={`${t.course.map}: ${ce.name}`}
                  className="h-48 w-full border-0"
                  loading="lazy"
                  src={`https://www.openstreetmap.org/export/embed.html?bbox=${ce.lng - 0.006},${ce.lat - 0.004},${ce.lng + 0.006},${ce.lat + 0.004}&layer=mapnik&marker=${ce.lat},${ce.lng}`}
                />
              )}
              <div className="p-5">
                <Link href={`/${locale}/centers/${ce.code.toLowerCase()}`} className="font-semibold hover:underline">{ce.name}</Link>
                <p className="mt-2 flex gap-2 text-[0.95rem] text-muted-foreground">
                  <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {ce.address ?? t.centers.addressPending}
                </p>
                {ce.openHours && <p className="mt-1 text-sm text-muted-foreground">{t.centers.openHours}: {ce.openHours}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {ce.phone && (
                    <a href={`tel:${ce.phone}`} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "rounded-full h-11 gap-2")}>
                      <Phone className="size-4" aria-hidden /> {t.course.call}
                    </a>
                  )}
                  {ce.lat != null && ce.lng != null && (
                    <a
                      href={`https://www.openstreetmap.org/directions?to=${ce.lat}%2C${ce.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className={cn(buttonVariants({ variant: "outline", size: "lg" }), "rounded-full h-11 gap-2")}
                    >
                      <Navigation className="size-4" aria-hidden /> {t.course.directions}
                    </a>
                  )}
                </div>
              </div>
            </div>
          ))}
        </aside>
      </div>
    </div>
  );
}
