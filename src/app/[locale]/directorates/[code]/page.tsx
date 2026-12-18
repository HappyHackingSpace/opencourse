import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Phone } from "lucide-react";
import { resolveLocale } from "@/i18n";
import { isLocale } from "@/i18n/config";
import { listCenters, listCourseCards, listDirectorates } from "@/server/catalog";
import { CategoryIcon } from "@/components/site/icons";
import { CourseCard } from "@/components/site/course-card";
import { CenterCard } from "@/components/site/center-card";

export async function generateMetadata({ params }: { params: Promise<{ locale: string; code: string }> }): Promise<Metadata> {
  const { locale, code } = await params;
  const d = (await listDirectorates(isLocale(locale) ? locale : "tr")).find((x) => x.code.toLowerCase() === code.toLowerCase());
  return { title: d?.name };
}

/**
 * Each directorate gets its own motif on top of its colour, so the pages feel distinct.
 * New directorates added from the panel cycle through the same set.
 */
const MOTIFS = [
  // diagonal stripes: movement, sport
  "bg-[repeating-linear-gradient(135deg,rgb(255_255_255/0.08)_0_14px,transparent_14px_36px)]",
  // soft circles: warmth
  "bg-[radial-gradient(circle_at_85%_20%,rgb(255_255_255/0.20)_0_90px,transparent_91px),radial-gradient(circle_at_70%_110%,rgb(255_255_255/0.12)_0_160px,transparent_161px),radial-gradient(circle_at_5%_0%,rgb(0_0_0/0.12)_0_120px,transparent_121px)]",
  // concentric rings: rhythm, music
  "bg-[repeating-radial-gradient(circle_at_100%_100%,rgb(255_255_255/0.09)_0_2px,transparent_2px_28px)]",
];
const PRESET: Record<string, number> = { GENCLIK: 0, KADIN: 1, KULTUR: 2 };
function motif(code: string) {
  const i = PRESET[code] ?? [...code].reduce((a, ch) => a + ch.charCodeAt(0), 0) % MOTIFS.length;
  return MOTIFS[i];
}

export default async function DirectoratePage({ params }: { params: Promise<{ locale: string; code: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const { code } = await params;
  const d = (await listDirectorates(locale)).find((x) => x.code.toLowerCase() === code.toLowerCase());
  if (!d) notFound();
  const [cards, centers] = await Promise.all([listCourseCards(locale, { directorate: [d.code] }), listCenters()]);
  const mine = centers.filter((c) => c.directorateId === d.id);

  return (
    <div>
      <section className="px-3 pt-4 sm:px-4">
        <div
          style={{ "--tone": d.color ?? "var(--vine)" } as React.CSSProperties}
          className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-[var(--tone)] text-white"
        >
          <span aria-hidden className={`decor pointer-events-none absolute inset-0 ${motif(d.code)}`} />
          <div className="relative grid gap-8 px-6 py-10 sm:px-10 sm:py-14 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
            <div>
              <Link href={`/${locale}/directorates`} className="inline-flex min-h-11 items-center gap-2 text-[0.95rem] font-medium text-white underline-offset-4 hover:underline">
                <ArrowLeft className="size-4" aria-hidden /> {t.directorates.title}
              </Link>
              <h1 className="mt-2 max-w-3xl font-heading text-4xl font-extrabold tracking-[-0.02em] text-balance sm:text-6xl">{d.name}</h1>
              <p className="mt-4 max-w-prose text-lg text-white">{d.about}</p>
              {d.phone && (
                <a href={`tel:${d.phone}`} className="mt-4 inline-flex min-h-11 items-center gap-2 font-semibold text-white"><Phone className="size-4" aria-hidden /> {d.phone}</a>
              )}
            </div>
            <dl className="flex gap-3">
              {(
                [
                  [cards.length, t.home.counters.courses],
                  [mine.length, t.home.counters.centers],
                ] as const
              )
                .filter(([n]) => n > 0)
                .map(([n, label]) => (
                <div key={label} className="flex min-w-28 flex-col-reverse rounded-2xl bg-white/15 px-5 py-4 ring-1 ring-white/25 backdrop-blur">
                  <dt className="text-sm font-medium text-white">{label}</dt>
                  <dd className="font-heading text-4xl font-extrabold">{n}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>
      <div className="mx-auto max-w-6xl space-y-16 px-4 pt-14">
        {d.services.length > 0 && (
          <section aria-labelledby="svc-h">
            <h2 id="svc-h" className="font-heading text-2xl font-bold tracking-tight">{t.directorates.services}</h2>
            <ul className="mt-5 grid gap-3 sm:grid-cols-3">
              {d.services.map((s) => (
                <li
                  key={s.title}
                  className="flex items-start gap-3 rounded-2xl p-5 ring-1 ring-border/60"
                  style={{ background: `color-mix(in oklab, ${d.color ?? "var(--vine)"} 8%, white)` }}
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl text-white" style={{ background: d.color ?? "var(--vine)" }}>
                    <CategoryIcon name={s.icon} className="size-5" />
                  </span>
                  <span>
                    <span className="block font-semibold">{s.title}</span>
                    {s.text && <span className="mt-1 block text-sm text-muted-foreground">{s.text}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section aria-labelledby="dc-h">
          <h2 id="dc-h" className="font-heading text-2xl font-bold tracking-tight">{t.directorates.courses}</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((c) => <CourseCard key={c.key} card={c} t={t} locale={locale} />)}
          </div>
        </section>
        {mine.length > 0 && (
          <section aria-labelledby="dce-h">
            <h2 id="dce-h" className="font-heading text-2xl font-bold tracking-tight">{t.directorates.centers}</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {mine.map((c) => <CenterCard key={c.id} c={c} t={t} locale={locale} />)}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
