import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { CheckCircle2, CircleSlash, FileText, HeartPulse, Phone, PhoneCall } from "lucide-react";
import { db, schema } from "@/db";
import { requireStaff, scopeOf } from "@/server/auth";
import { groupLabel, personInScope } from "@/server/panel/scope";
import { STATUS_LABEL_TR } from "@/server/enrollment";
import { getSettings } from "@/lib/site";
import { OPS_ROLES } from "@/components/panel/nav";
import { StatusPill, APP_TONE } from "@/components/status-badge";
import { ageOn, todayIso } from "@/domain/age";
import { maskTckn } from "@/domain/tckn";
import { formatPhone } from "@/domain/phone";
import { ContactForm } from "./contact-form";
import { cn } from "@/lib/utils";

export const metadata = { title: "Kursiyer" };

const ENROLL_TR = { active: "Devam ediyor", completed: "Tamamladı", dropped: "Bıraktı", removed: "Çıkarıldı" } as const;
const SMS_TR = { queued: "Sırada", sent: "Gönderildi", delivered: "Teslim edildi", failed: "Başarısız", cancelled: "İptal" } as const;
const d = (x: Date | null | undefined) => (x ? x.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" }) : "-");
const dtm = (x: Date | null | undefined) =>
  x ? x.toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Istanbul" }) : "-";

function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60">
      <header className="flex items-center justify-between border-b px-5 py-3">
        <h2 className="font-heading text-[0.95rem] font-semibold">{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaff(OPS_ROLES);
  const id = Number((await params).id);
  const person = id ? await db.query.persons.findFirst({ where: eq(schema.persons.id, id) }) : null;
  if (!person || !(await personInScope(user, id))) notFound();
  const scope = scopeOf(user);

  const guardians = await db
    .select({ p: schema.persons, rel: schema.guardianships.relation })
    .from(schema.guardianships)
    .innerJoin(schema.persons, eq(schema.persons.id, schema.guardianships.guardianId))
    .where(eq(schema.guardianships.childId, id));
  const children = await db
    .select({ p: schema.persons, rel: schema.guardianships.relation })
    .from(schema.guardianships)
    .innerJoin(schema.persons, eq(schema.persons.id, schema.guardianships.childId))
    .where(eq(schema.guardianships.guardianId, id));

  const apps = await db
    .select({ a: schema.applications, g: schema.groups, c: schema.courses, center: schema.centers, t: schema.terms, e: schema.enrollments })
    .from(schema.applications)
    .innerJoin(schema.groups, eq(schema.groups.id, schema.applications.groupId))
    .innerJoin(schema.courses, eq(schema.courses.id, schema.groups.courseId))
    .innerJoin(schema.terms, eq(schema.terms.id, schema.groups.termId))
    .leftJoin(schema.centers, eq(schema.centers.id, schema.groups.centerId))
    .leftJoin(schema.enrollments, eq(schema.enrollments.applicationId, schema.applications.id))
    .where(and(eq(schema.applications.personId, id), scope === null ? undefined : eq(schema.courses.directorateId, scope)))
    .orderBy(desc(schema.applications.createdAt));

  const docs = apps.length
    ? await db
        .select({
          id: schema.applicationDocuments.id,
          applicationId: schema.applicationDocuments.applicationId,
          name: schema.applicationDocuments.name,
          size: schema.applicationDocuments.size,
        })
        .from(schema.applicationDocuments)
        .where(inArray(schema.applicationDocuments.applicationId, apps.map((x) => x.a.id)))
        .orderBy(schema.applicationDocuments.id)
    : [];

  const groupIds = apps.map((x) => x.g.id);
  const att = groupIds.length
    ? await db
        .select({ groupId: schema.attendance.groupId, status: schema.attendance.status, n: sql<number>`count(*)` })
        .from(schema.attendance)
        .where(and(eq(schema.attendance.personId, id), inArray(schema.attendance.groupId, groupIds)))
        .groupBy(schema.attendance.groupId, schema.attendance.status)
    : [];
  const attBy = new Map<number, { present: number; absent: number; excused: number }>();
  for (const r of att) {
    const v = attBy.get(r.groupId) ?? { present: 0, absent: 0, excused: 0 };
    v[r.status] = Number(r.n);
    attBy.set(r.groupId, v);
  }

  const consents = await db.select().from(schema.consents).where(eq(schema.consents.personId, id)).orderBy(desc(schema.consents.createdAt)).limit(10);

  const phones = [person.phone, ...guardians.map((g) => g.p.phone)].filter(Boolean) as string[];
  const smsWhere = or(eq(schema.smsMessages.personId, id), phones.length ? inArray(schema.smsMessages.phone, phones) : undefined);
  const sms = await db
    .select()
    .from(schema.smsMessages)
    .where(
      and(
        smsWhere,
        // Login codes for staff are not part of a trainee's history; other directorates' messages stay private.
        or(isNull(schema.smsMessages.directorateId), scope === null ? undefined : eq(schema.smsMessages.directorateId, scope)),
        sql`${schema.smsMessages.kind} != 'otp'`,
      ),
    )
    .orderBy(desc(schema.smsMessages.createdAt))
    .limit(30);

  const { neighborhoods } = await getSettings();
  const age = person.birthDate ? ageOn(person.birthDate, todayIso()) : null;

  return (
    <div className="max-w-6xl">
      <Link href="/dashboard/trainees" className="text-sm text-muted-foreground hover:text-foreground">Kursiyerler</Link>
      <div className="mt-1 mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight">
            {person.firstName} {person.lastName}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {person.tckn ? `TC ${maskTckn(person.tckn)}` : person.foreignIdNo ? `Yabancı kimlik ${person.foreignIdNo}` : "Kimlik no yok"}
            {person.birthDate && `, ${d(new Date(person.birthDate))} (${age} yaş)`}
            {person.gender && `, ${person.gender === "K" ? "Kadın" : "Erkek"}`}
          </p>
        </div>
        <Link href={`/dashboard/desk`} className="text-sm font-medium text-primary hover:underline">
          Yeni kurs kaydı
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <Section title="Başvurular ve kurs geçmişi" aside={<span className="text-xs text-muted-foreground">{apps.length} kayıt</span>}>
            {apps.length === 0 ? (
              <p className="px-5 py-6 text-sm text-muted-foreground">Müdürlüğünüzde başvurusu yok.</p>
            ) : (
              <ul className="divide-y">
                {apps.map(({ a, g, c, center, t, e }) => {
                  const at = attBy.get(g.id);
                  const absent = at?.absent ?? 0;
                  return (
                    <li key={a.id} className="grid gap-2 px-5 py-3.5 sm:grid-cols-[1fr_auto]">
                      <div className="min-w-0">
                        <Link href={`/dashboard/applications?term=${t.id}&group=${g.id}`} className="font-medium hover:underline">
                          {groupLabel(c, g, center)}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {t.name}, no {a.number}, {a.channel === "desk" ? "masadan" : "online"} {d(a.createdAt)}
                          {a.cancelReason && `, ${a.cancelReason}`}
                        </p>
                        {(a.healthDeclared || a.healthNote || a.emergencyPhone || docs.some((x) => x.applicationId === a.id)) && (
                          <ul className="mt-2 space-y-1.5 text-sm">
                            {(a.healthDeclared || a.healthNote) && (
                              <li className="flex gap-2">
                                <HeartPulse className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                                <span>
                                  {a.healthDeclared ? "Sağlık beyanını onayladı." : "Sağlık beyanını onaylamadı."}
                                  {a.healthNote && (
                                    <span className="mt-1 block rounded-md bg-status-wait-wash px-2.5 py-1.5 text-status-wait">
                                      <span className="font-semibold">Bildirdiği rahatsızlık:</span> {a.healthNote}
                                    </span>
                                  )}
                                </span>
                              </li>
                            )}
                            {a.emergencyPhone && (
                              <li className="flex gap-2">
                                <PhoneCall className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                                <span>
                                  Acil durumda: {a.emergencyName} ({a.emergencyRelation}),{" "}
                                  <a href={`tel:${a.emergencyPhone}`} className="font-medium tabular-nums text-primary hover:underline">{formatPhone(a.emergencyPhone)}</a>
                                </span>
                              </li>
                            )}
                            {docs.filter((x) => x.applicationId === a.id).map((doc) => (
                              <li key={doc.id} className="flex gap-2">
                                <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                                <a href={`/api/documents/${doc.id}`} className="min-w-0 truncate font-medium text-primary hover:underline">
                                  {doc.name}
                                </a>
                                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{Math.max(1, Math.round(doc.size / 1024))} KB</span>
                              </li>
                            ))}
                          </ul>
                        )}
                        {at && (
                          <p className="mt-1.5 text-xs">
                            Yoklama: {at.present} var, <span className={cn(absent >= c.absenceLimit && "font-semibold text-destructive")}>{absent} yok</span>, {at.excused} izinli
                            <span className="text-muted-foreground"> (sınır {c.absenceLimit})</span>
                          </p>
                        )}
                      </div>
                      <div className="flex flex-col items-start gap-1 sm:items-end">
                        <StatusPill tone={APP_TONE[a.status]}>
                          {STATUS_LABEL_TR[a.status]}
                          {a.status === "waitlist" && a.queueNo ? ` ${a.queueNo}` : ""}
                        </StatusPill>
                        {e && <span className="text-xs text-muted-foreground">{ENROLL_TR[e.status]}</span>}
                        {a.status === "invited" && <span className="text-xs text-status-wait">Son: {dtm(a.inviteExpiresAt)}</span>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>

          <Section title="Gönderilen SMS’ler">
            {sms.length === 0 ? (
              <p className="px-5 py-6 text-sm text-muted-foreground">SMS gönderilmemiş.</p>
            ) : (
              <ul className="divide-y">
                {sms.map((m) => (
                  <li key={m.id} className="px-5 py-3">
                    <p className="text-sm leading-relaxed">{m.body}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {dtm(m.sentAt ?? m.createdAt)}, {formatPhone(m.phone)}, {SMS_TR[m.status]}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>

        <div className="space-y-6">
          <Section title="İletişim">
            <div className="px-5 py-4">
              <p className="mb-3 flex items-center gap-1.5 text-xs">
                {person.phoneVerifiedAt ? (
                  <>
                    <CheckCircle2 className="size-3.5 text-status-open" /> Telefon doğrulandı {d(person.phoneVerifiedAt)}
                  </>
                ) : (
                  <>
                    <CircleSlash className="size-3.5 text-status-wait" /> Telefon doğrulanmadı
                  </>
                )}
              </p>
              <ContactForm person={person} neighborhoods={neighborhoods} />
            </div>
          </Section>

          {(guardians.length > 0 || children.length > 0) && (
            <Section title={guardians.length ? "Veli" : "Velisi olduğu çocuklar"}>
              <ul className="divide-y">
                {[...guardians, ...children].map(({ p, rel }) => (
                  <li key={p.id} className="px-5 py-3 text-sm">
                    <Link href={`/dashboard/trainees/${p.id}`} className="font-medium hover:underline">
                      {p.firstName} {p.lastName}
                    </Link>
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      {rel}
                      {p.phone && (
                        <>
                          , <Phone className="size-3" /> {formatPhone(p.phone)}
                        </>
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section title="İzinler">
            {consents.length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted-foreground">Kayıtlı izin yok.</p>
            ) : (
              <ul className="divide-y text-sm">
                {consents.map((c) => (
                  <li key={c.id} className="px-5 py-3">
                    <p className="text-xs text-muted-foreground">
                      {d(c.createdAt)}, {c.channel === "desk" ? "masada" : "online"}
                    </p>
                    <dl className="mt-1.5 grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 text-xs">
                      <dt>Aydınlatma metni</dt>
                      <dd className="font-medium">{c.privacyAck ? "Okundu" : "Hayır"}</dd>
                      <dt>Fotoğraf ve video</dt>
                      <dd className={cn("font-medium", !c.photoVideo && "text-status-wait")}>{c.photoVideo ? "Onay var" : "Onay yok"}</dd>
                      <dt>Duyuru SMS’leri</dt>
                      <dd className="font-medium">{c.smsAnnouncements ? "Onay var" : "Onay yok"}</dd>
                    </dl>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}
