import "server-only";
import { and, desc, eq, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { ACTIVE_STATUSES, type ApplicationStatus } from "@/db/schema";
import { scopeOf, type StaffUser } from "@/server/auth";
import { normalizePhone } from "@/domain/phone";
import { formatDays, formatTimeRange } from "@/domain/format";

export type RecipientCriteria = {
  audience: "trainees" | "instructors";
  /** "all" is for instructors only: everyone in the directorate with a phone number. */
  mode: "group" | "course" | "center" | "status" | "list" | "all";
  termId?: number;
  groupId?: number;
  courseId?: number;
  centerId?: number;
  status?: ApplicationStatus | "active";
  phones?: string;
  announcement: boolean;
};

export type Recipient = {
  phone: string;
  personId: number | null;
  applicationId: number | null;
  vars: Record<string, string>;
};

export type RecipientResult = {
  recipients: Recipient[];
  excludedNoConsent: number;
  unmatchedPhones: number;
};

export function parseCriteria(fd: FormData): RecipientCriteria {
  const n = (k: string) => (fd.get(k) ? Number(fd.get(k)) : undefined);
  return {
    audience: fd.get("audience") === "instructors" ? "instructors" : "trainees",
    mode: (String(fd.get("mode") ?? "group") as RecipientCriteria["mode"]) || "group",
    termId: n("termId"),
    groupId: n("groupId"),
    courseId: n("courseId"),
    centerId: n("centerId"),
    status: (String(fd.get("status") ?? "active") || "active") as RecipientCriteria["status"],
    phones: String(fd.get("phones") ?? ""),
    announcement: fd.get("announcement") === "on",
  };
}

/** Resolves recipients within the user's directorate; one message per phone and person. */
export async function resolveRecipients(user: StaffUser, c: RecipientCriteria): Promise<RecipientResult> {
  if (c.audience === "instructors") return resolveInstructors(user, c);
  const conds: SQL[] = [];
  const scope = scopeOf(user);
  if (scope !== null) conds.push(eq(schema.courses.directorateId, scope));
  if (c.termId) conds.push(eq(schema.groups.termId, c.termId));
  const statuses: ApplicationStatus[] = !c.status || c.status === "active" ? ACTIVE_STATUSES : [c.status];
  conds.push(inArray(schema.applications.status, statuses));
  let listed: string[] = [];
  if (c.mode === "group") conds.push(eq(schema.groups.id, c.groupId ?? -1));
  if (c.mode === "course") conds.push(eq(schema.courses.id, c.courseId ?? -1));
  if (c.mode === "center") conds.push(eq(schema.groups.centerId, c.centerId ?? -1));
  if (c.mode === "list") {
    listed = [...new Set((c.phones ?? "").split(/[\s,;]+/).map((p) => normalizePhone(p)).filter((p): p is string => !!p))];
    conds.push(inArray(schema.applications.contactPhone, listed.length ? listed : ["-"]));
  }

  const rows = await db
    .select({
      applicationId: schema.applications.id,
      number: schema.applications.number,
      phone: schema.applications.contactPhone,
      personId: schema.persons.id,
      firstName: schema.persons.firstName,
      course: schema.courses.nameTr,
      center: schema.centers.name,
      centerPhone: schema.centers.phone,
      days: schema.groups.days,
      start: schema.groups.startTime,
      end: schema.groups.endTime,
    })
    .from(schema.applications)
    .innerJoin(schema.groups, eq(schema.groups.id, schema.applications.groupId))
    .innerJoin(schema.courses, eq(schema.courses.id, schema.groups.courseId))
    .innerJoin(schema.persons, eq(schema.persons.id, schema.applications.personId))
    .leftJoin(schema.centers, eq(schema.centers.id, schema.groups.centerId))
    .where(and(...conds))
    .orderBy(schema.applications.id);

  // Latest consent per person decides whether announcement SMS may go out.
  let noConsent = new Set<number>();
  if (c.announcement && rows.length) {
    const consents = await db
      .select({ personId: schema.consents.personId, sms: schema.consents.smsAnnouncements, id: schema.consents.id })
      .from(schema.consents)
      .where(inArray(schema.consents.personId, [...new Set(rows.map((r) => r.personId))]))
      .orderBy(schema.consents.id);
    const latest = new Map<number, boolean>();
    for (const k of consents) latest.set(k.personId, k.sms);
    noConsent = new Set(rows.filter((r) => !latest.get(r.personId)).map((r) => r.personId));
  }

  const seen = new Set<string>();
  const recipients: Recipient[] = [];
  let excluded = 0;
  for (const r of rows) {
    const key = `${r.phone}|${r.personId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (noConsent.has(r.personId)) {
      excluded++;
      continue;
    }
    recipients.push({
      phone: r.phone,
      personId: r.personId,
      applicationId: r.applicationId,
      vars: {
        ad: r.firstName,
        kurs: r.course,
        merkez: r.center ?? "",
        merkez_tel: r.centerPhone ?? "",
        gun: formatDays(r.days, "tr"),
        saat: formatTimeRange(r.start, r.end),
        no: r.number,
      },
    });
  }
  const matched = new Set(rows.map((r) => r.phone));
  return { recipients, excludedNoConsent: excluded, unmatchedPhones: listed.filter((p) => !matched.has(p)).length };
}

/** Templates visible to the user: directorate overrides win over system defaults. */
export async function templatesFor(directorateId: number | null) {
  const rows = await db
    .select()
    .from(schema.smsTemplates)
    .where(
      directorateId
        ? or(isNull(schema.smsTemplates.directorateId), eq(schema.smsTemplates.directorateId, directorateId))
        : isNull(schema.smsTemplates.directorateId),
    );
  const byKey = new Map<string, (typeof rows)[number]>();
  for (const r of rows) if (!byKey.has(r.key) || r.directorateId) byKey.set(r.key, r);
  return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

export async function batchesFor(user: StaffUser) {
  const scope = scopeOf(user);
  const batches = await db
    .select({
      b: schema.smsBatches,
      creator: schema.users.fullName,
    })
    .from(schema.smsBatches)
    .leftJoin(schema.users, eq(schema.users.id, schema.smsBatches.createdBy))
    .where(scope !== null ? eq(schema.smsBatches.directorateId, scope) : undefined)
    .orderBy(desc(schema.smsBatches.id))
    .limit(50);
  const ids = batches.map((b) => b.b.id);
  const counts = ids.length
    ? await db
        .select({ batchId: schema.smsMessages.batchId, status: schema.smsMessages.status, n: sql<number>`count(*)` })
        .from(schema.smsMessages)
        .where(inArray(schema.smsMessages.batchId, ids))
        .groupBy(schema.smsMessages.batchId, schema.smsMessages.status)
    : [];
  return batches.map(({ b, creator }) => {
    const c: Record<string, number> = {};
    for (const r of counts) if (r.batchId === b.id) c[r.status] = Number(r.n);
    return { ...b, creator, counts: c };
  });
}

/**
 * Instructors of the chosen groups (or all of the directorate's instructors). Announcement consent
 * does not apply: these are work messages to staff. Template variables come from the instructor's
 * first matching group.
 */
async function resolveInstructors(user: StaffUser, c: RecipientCriteria): Promise<RecipientResult> {
  const scope = scopeOf(user);
  const vars = (name: string) => ({ ad: name.split(/\s+/)[0] ?? name, kurs: "", merkez: "", merkez_tel: "", gun: "", saat: "", no: "" });
  if (c.mode === "all") {
    const rows = await db
      .select({ id: schema.instructors.id, name: schema.instructors.fullName, phone: schema.instructors.phone })
      .from(schema.instructors)
      .where(scope !== null ? eq(schema.instructors.directorateId, scope) : undefined)
      .orderBy(schema.instructors.fullName);
    return { recipients: uniquePhones(rows.map((r) => ({ phone: r.phone, vars: vars(r.name) }))), excludedNoConsent: 0, unmatchedPhones: 0 };
  }
  const conds: SQL[] = [];
  if (scope !== null) conds.push(eq(schema.courses.directorateId, scope));
  if (c.termId) conds.push(eq(schema.groups.termId, c.termId));
  if (c.mode === "group") conds.push(eq(schema.groups.id, c.groupId ?? -1));
  else if (c.mode === "course") conds.push(eq(schema.courses.id, c.courseId ?? -1));
  else if (c.mode === "center") conds.push(eq(schema.groups.centerId, c.centerId ?? -1));
  else return { recipients: [], excludedNoConsent: 0, unmatchedPhones: 0 };
  const rows = await db
    .select({
      name: schema.instructors.fullName,
      phone: schema.instructors.phone,
      course: schema.courses.nameTr,
      center: schema.centers.name,
      centerPhone: schema.centers.phone,
      days: schema.groups.days,
      start: schema.groups.startTime,
      end: schema.groups.endTime,
    })
    .from(schema.groupInstructors)
    .innerJoin(schema.instructors, eq(schema.instructors.id, schema.groupInstructors.instructorId))
    .innerJoin(schema.groups, eq(schema.groups.id, schema.groupInstructors.groupId))
    .innerJoin(schema.courses, eq(schema.courses.id, schema.groups.courseId))
    .leftJoin(schema.centers, eq(schema.centers.id, schema.groups.centerId))
    .where(and(...conds))
    .orderBy(schema.instructors.fullName, schema.groups.startTime);
  return {
    recipients: uniquePhones(
      rows.map((r) => ({
        phone: r.phone,
        vars: {
          ...vars(r.name),
          kurs: r.course,
          merkez: r.center ?? "",
          merkez_tel: r.centerPhone ?? "",
          gun: formatDays(r.days, "tr"),
          saat: formatTimeRange(r.start, r.end),
        },
      })),
    ),
    excludedNoConsent: 0,
    unmatchedPhones: 0,
  };
}

function uniquePhones(rows: { phone: string | null; vars: Record<string, string> }[]): Recipient[] {
  const seen = new Set<string>();
  const out: Recipient[] = [];
  for (const r of rows) {
    const phone = r.phone ? normalizePhone(r.phone) : null;
    if (!phone || seen.has(phone)) continue;
    seen.add(phone);
    out.push({ phone, personId: null, applicationId: null, vars: r.vars });
  }
  return out;
}
