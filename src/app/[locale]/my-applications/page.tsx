import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, MapPin } from "lucide-react";
import { getDictionary, resolveLocale } from "@/i18n";
import { isLocale, pick } from "@/i18n/config";
import { fmt } from "@/i18n/fmt";
import { myApplications } from "@/server/citizen";
import { formatPhone } from "@/domain/phone";
import { formatDays, formatTimeRange } from "@/domain/format";
import { APP_TONE, StatusPill } from "@/components/status-badge";
import { CancelButton, LookupForm, SignOutButton } from "@/components/site/my-apps";
import { dateLabel } from "@/components/site/labels";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: (await getDictionary(isLocale(locale) ? locale : "tr")).my.title, robots: { index: false } };
}

const ACTIVE = ["pending", "principal", "waitlist", "invited", "enrolled"];

export default async function MyApplicationsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const data = await myApplications();

  if (!data)
    return (
      <div className="mx-auto max-w-xl px-4 py-10 sm:py-14">
        <h1 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">{t.my.title}</h1>
        <p className="mt-3 text-lg">{t.my.lead}</p>
        <p className="mt-2 text-muted-foreground">{t.my.leadGuardian}</p>
        <div className="mt-8 rounded-3xl bg-card shadow-soft ring-1 ring-border/60 p-5 sm:p-7">
          <LookupForm />
        </div>
      </div>
    );

  const statusText = (s: string, q: number | null) => (s === "waitlist" ? fmt(t.my.status.waitlist, { n: q ?? "" }) : t.my.status[s as keyof typeof t.my.status]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">{t.my.title}</h1>
          <p className="mt-2 text-muted-foreground">{fmt(t.my.listTitle, { phone: formatPhone(data.phone) })}</p>
        </div>
        <SignOutButton />
      </div>

      {data.apps.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed p-8 text-center">
          <p>{t.my.empty}</p>
          <Link href={`/${locale}/courses`} className="mt-3 inline-block font-semibold text-vine underline-offset-4 hover:underline">{t.apply.browse}</Link>
        </div>
      ) : (
        <ul className="mt-8 space-y-4">
          {data.apps.map(({ a, p, g, c, ce, t: term }) => {
            const course = pick(c, "name", locale);
            return (
              <li key={a.id} className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm text-muted-foreground">
                      {t.my.person}: <span className="font-semibold text-foreground">{p.firstName} {p.lastName}</span>
                    </p>
                    <h2 className="mt-1 font-heading text-xl font-bold">
                      <Link href={`/${locale}/courses/${c.id}`} className="hover:underline">{course}</Link>
                      {g.label && <span className="font-sans text-base font-normal text-muted-foreground"> ({g.label})</span>}
                    </h2>
                  </div>
                  <StatusPill tone={APP_TONE[a.status]}>{statusText(a.status, a.queueNo)}</StatusPill>
                </div>
                <dl className="mt-3 grid gap-x-6 gap-y-1 text-[0.95rem] sm:grid-cols-2">
                  <div><dt className="inline text-muted-foreground">{t.my.number}: </dt><dd className="inline font-semibold tabular-nums">{a.number}</dd></div>
                  <div><dt className="inline text-muted-foreground">{t.my.appliedOn}: </dt><dd className="inline">{dateLabel(locale, a.createdAt)}</dd></div>
                  {ce && (
                    <div className="flex gap-1.5"><dt className="sr-only">{t.course.center}</dt><MapPin className="mt-0.5 size-4 text-muted-foreground" aria-hidden /><dd>{ce.name}</dd></div>
                  )}
                  <div><dt className="sr-only">{t.course.time}</dt><dd>{[formatDays(g.days, locale), formatTimeRange(g.startTime, g.endTime)].filter(Boolean).join(", ")}</dd></div>
                  <div className="text-muted-foreground sm:col-span-2"><dt className="sr-only">{t.course.term}</dt><dd>{term.name}</dd></div>
                </dl>
                {a.status === "invited" && a.inviteExpiresAt && (
                  <p className="mt-3 flex items-center gap-2 rounded-xl bg-status-soon-wash px-3.5 py-2.5 text-[0.95rem] font-medium text-status-soon">
                    <CalendarClock className="size-4 shrink-0" aria-hidden />
                    {fmt(t.my.inviteUntil, {
                      date: a.inviteExpiresAt.toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Istanbul" }),
                    })}
                  </p>
                )}
                {ACTIVE.includes(a.status) && (
                  <div className="mt-4 flex justify-end">
                    <CancelButton id={a.id} label={`${course}, ${p.firstName} ${p.lastName}`} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
