import type { Metadata } from "next";
import { CalendarDays, MapPin } from "lucide-react";
import { getDictionary, resolveLocale } from "@/i18n";
import { isLocale } from "@/i18n/config";
import { listAnnouncements } from "@/server/catalog";
import { dateLabel } from "@/components/site/labels";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: (await getDictionary(isLocale(locale) ? locale : "tr")).announcements.title };
}

export default async function AnnouncementsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const items = await listAnnouncements(locale);
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
      <h1 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">{t.announcements.title}</h1>
      {items.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed p-8 text-center text-muted-foreground">{t.announcements.empty}</p>
      ) : (
        <ol className="mt-8 space-y-4">
          {items.map((n) => (
            <li key={n.id}>
              <article className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-5 sm:p-6">
                <p className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-4" aria-hidden /> <time dateTime={n.date}>{dateLabel(locale, n.date)}</time></span>
                  <span className={n.kind === "event" ? "rounded-full bg-grape-wash px-2 py-0.5 font-semibold text-grape" : "rounded-full bg-muted px-2 py-0.5 font-semibold"}>
                    {n.kind === "event" ? t.announcements.event : t.announcements.announcement}
                  </span>
                </p>
                <h2 className="mt-2 font-heading text-xl font-bold">{n.title}</h2>
                <p className="mt-2 leading-relaxed">{n.body}</p>
                {n.location && (
                  <p className="mt-3 flex items-center gap-1.5 text-[0.95rem] text-muted-foreground">
                    <MapPin className="size-4" aria-hidden /> {t.announcements.location}: {n.location}
                  </p>
                )}
              </article>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
