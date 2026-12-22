import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { BadgeCheck, ShieldX } from "lucide-react";
import { db, schema } from "@/db";
import { getDictionary, resolveLocale } from "@/i18n";
import { isLocale, pick } from "@/i18n/config";
import { dateLabel } from "@/components/site/labels";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: (await getDictionary(isLocale(locale) ? locale : "tr")).cert.title, robots: { index: false } };
}

// Only initials of the surname are shown: enough to match a paper certificate, not enough to identify someone.
const mask = (first: string, last: string) => `${first} ${last.slice(0, 1)}${"*".repeat(Math.max(2, last.length - 1))}`;

export default async function VerifyCertificate({ params }: { params: Promise<{ locale: string; code: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const { code } = await params;
  const row = await db
    .select({ cert: schema.certificates, p: schema.persons, c: schema.courses })
    .from(schema.certificates)
    .innerJoin(schema.persons, eq(schema.persons.id, schema.certificates.personId))
    .innerJoin(schema.courses, eq(schema.courses.id, schema.certificates.courseId))
    .where(eq(schema.certificates.verifyCode, code.slice(0, 64)))
    .get();

  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:py-16">
      <h1 className="font-heading text-3xl font-bold tracking-tight">{t.cert.title}</h1>
      {row ? (
        <div className="mt-6 rounded-3xl border-2 border-status-open/40 bg-status-open-wash p-6" role="status">
          <p className="flex items-center gap-2 font-heading text-xl font-bold text-status-open">
            <BadgeCheck className="size-6" aria-hidden /> {t.cert.valid}
          </p>
          <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-lg">
            <dt className="text-muted-foreground">{t.cert.holder}</dt><dd className="font-semibold">{mask(row.p.firstName, row.p.lastName)}</dd>
            <dt className="text-muted-foreground">{t.cert.course}</dt><dd className="font-semibold">{pick(row.c, "name", locale)}</dd>
            <dt className="text-muted-foreground">{t.cert.number}</dt><dd className="tabular-nums">{row.cert.number}</dd>
            <dt className="text-muted-foreground">{t.cert.issued}</dt><dd>{dateLabel(locale, row.cert.issuedAt)}</dd>
          </dl>
        </div>
      ) : (
        <div className="mt-6 rounded-3xl border-2 border-destructive/30 bg-red-50 p-6" role="status">
          <p className="flex items-center gap-2 font-heading text-xl font-bold text-destructive">
            <ShieldX className="size-6" aria-hidden /> {t.cert.invalid}
          </p>
        </div>
      )}
    </div>
  );
}
