import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { and, asc, eq, inArray, lt, ne, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import {
  ACTIVE_STATUSES,
  SEAT_STATUSES,
  type ApplicationStatus,
  type Gender,
  type GenderRule,
} from "@/db/schema";
import { ageOn, isMinor } from "@/domain/age";
import { slotsOverlap } from "@/domain/schedule";
import { formatDays } from "@/domain/format";
import { sendTemplated } from "./sms";
import { requirementsFor } from "./requirements";
import type { PreparedDocument } from "./uploads";

type Group = typeof schema.groups.$inferSelect;
type Course = typeof schema.courses.$inferSelect;
type Term = typeof schema.terms.$inferSelect;

export type GroupState = "open" | "waitlist" | "closed" | "soon";

export type RuleError =
  | "not_available" // group has no center, schedule or capacity yet
  | "window" // outside the application window
  | "age"
  | "gender"
  | "education"
  | "health"
  | "duplicate_course"
  | "conflict"
  | "term_limit"
  | "full"
  | "identity_mismatch"
  | "guardian_required"
  | "contact_required"
  | "documents_required"
  | "id_not_seen"
  | "privacy_required"
  | "lottery_done"
  | "lottery_not_ready";

export class RuleViolation extends Error {
  constructor(
    public readonly errors: RuleError[],
    public readonly suggestions: number[] = [],
  ) {
    super(errors.join(","));
  }
}

// ---- Pure rules -----------------------------------------------------------------------------

export const effectiveAge = (g: Group, c: Course) => ({
  min: g.ageMin ?? c.ageMin,
  max: g.ageMax ?? c.ageMax,
});
export const effectiveGender = (g: Group, c: Course): GenderRule => g.gender ?? c.gender;

/** A group can take applications only once center, schedule and capacity are known. */
export function isConfigured(g: Group, c: Course): boolean {
  return Boolean(
    g.published && c.published && g.centerId && g.capacity && g.startTime && g.endTime && g.days.length,
  );
}

export function windowOpen(t: Term, now = new Date()) {
  return t.applyOpensAt <= now && now <= t.applyClosesAt;
}

export type Counts = { seats: number; waitlist: number; pending: number };

export function groupState(g: Group, c: Course, t: Term, counts: Counts, now = new Date()): GroupState {
  if (!isConfigured(g, c) || !t.active) return "soon";
  if (now < t.applyOpensAt) return "soon";
  if (now > t.applyClosesAt) return "closed";
  if (g.placementMethod === "lottery" && !g.lotteryDrawnAt) return "open";
  const cap = g.capacity ?? 0;
  if (counts.seats < cap) return "open";
  if (counts.waitlist < g.waitlistLimit) return "waitlist";
  return "closed";
}

export type Applicant = { birthDate: string; gender: Gender };

export function personalRuleErrors(a: Applicant, g: Group, c: Course, t: Term): RuleError[] {
  const errors: RuleError[] = [];
  const { min, max } = effectiveAge(g, c);
  const age = ageOn(a.birthDate, t.classesStart);
  if ((min != null && age < min) || (max != null && age > max)) errors.push("age");
  const gr = effectiveGender(g, c);
  if (gr !== "mixed" && gr !== a.gender) errors.push("gender");
  return errors;
}

// ---- Queries ----------------------------------------------------------------------------------

export async function countsFor(groupIds: number[], q: Tx | typeof db = db): Promise<Map<number, Counts>> {
  const map = new Map<number, Counts>();
  for (const id of groupIds) map.set(id, { seats: 0, waitlist: 0, pending: 0 });
  if (!groupIds.length) return map;
  const rows = await q
    .select({ groupId: schema.applications.groupId, status: schema.applications.status, n: sql<number>`count(*)` })
    .from(schema.applications)
    .where(and(inArray(schema.applications.groupId, groupIds), inArray(schema.applications.status, ACTIVE_STATUSES)))
    .groupBy(schema.applications.groupId, schema.applications.status);
  for (const r of rows) {
    const c = map.get(r.groupId)!;
    if (SEAT_STATUSES.includes(r.status)) c.seats += Number(r.n);
    else if (r.status === "waitlist") c.waitlist += Number(r.n);
    else if (r.status === "pending") c.pending += Number(r.n);
  }
  return map;
}

async function loadGroup(q: Tx | typeof db, groupId: number) {
  const g = await q.query.groups.findFirst({ where: eq(schema.groups.id, groupId) });
  if (!g) throw new Error("Grup bulunamadı");
  const c = (await q.query.courses.findFirst({ where: eq(schema.courses.id, g.courseId) }))!;
  const t = (await q.query.terms.findFirst({ where: eq(schema.terms.id, g.termId) }))!;
  const center = g.centerId ? ((await q.query.centers.findFirst({ where: eq(schema.centers.id, g.centerId) })) ?? null) : null;
  return { g, c, t, center };
}

/** Errors that depend on the person's other applications in the same term. */
async function historyErrors(q: Tx | typeof db, personId: number, g: Group, t: Term): Promise<RuleError[]> {
  const mine = await q
    .select({ app: schema.applications, group: schema.groups })
    .from(schema.applications)
    .innerJoin(schema.groups, eq(schema.groups.id, schema.applications.groupId))
    .where(
      and(
        eq(schema.applications.personId, personId),
        eq(schema.groups.termId, t.id),
        inArray(schema.applications.status, ACTIVE_STATUSES),
      ),
    );
  const errors: RuleError[] = [];
  if (mine.some((m) => m.group.courseId === g.courseId)) errors.push("duplicate_course");
  const slot = (x: Group) => ({ days: x.days, start: x.startTime, end: x.endTime });
  if (mine.some((m) => m.group.id !== g.id && slotsOverlap(slot(m.group), slot(g)))) errors.push("conflict");
  const distinctCourses = new Set(mine.map((m) => m.group.courseId));
  if (!distinctCourses.has(g.courseId) && distinctCourses.size >= t.maxCoursesPerPerson) errors.push("term_limit");
  return errors;
}

/** Open groups the applicant is eligible for: same course first, then the same category. */
export async function suggestGroups(applicant: Applicant, excludeGroupId: number, personId?: number | null) {
  const { c: baseCourse } = await loadGroup(db, excludeGroupId);
  const rows = await db
    .select({ g: schema.groups, c: schema.courses, t: schema.terms })
    .from(schema.groups)
    .innerJoin(schema.courses, eq(schema.courses.id, schema.groups.courseId))
    .innerJoin(schema.terms, eq(schema.terms.id, schema.groups.termId))
    .where(and(ne(schema.groups.id, excludeGroupId), eq(schema.courses.categoryId, baseCourse.categoryId)));
  const counts = await countsFor(rows.map((r) => r.g.id));
  const out: { groupId: number; sameCourse: boolean }[] = [];
  for (const r of rows) {
    const state = groupState(r.g, r.c, r.t, counts.get(r.g.id)!);
    if (state !== "open" && state !== "waitlist") continue;
    if (personalRuleErrors(applicant, r.g, r.c, r.t).length) continue;
    if (personId && (await historyErrors(db, personId, r.g, r.t)).length) continue;
    out.push({ groupId: r.g.id, sameCourse: r.c.id === baseCourse.id });
  }
  out.sort((a, b) => Number(b.sameCourse) - Number(a.sameCourse));
  return out.slice(0, 4).map((o) => o.groupId);
}

// ---- Application --------------------------------------------------------------------------

export type ApplicationInput = {
  groupId: number;
  channel: "online" | "desk";
  enteredBy?: number | null;
  person: {
    tckn: string | null;
    foreignIdNo?: string | null;
    firstName: string;
    lastName: string;
    birthDate: string;
    gender: Gender;
    phone: string | null;
    email?: string | null;
    neighborhood?: string | null;
    address?: string | null;
  };
  guardian?: { firstName: string; lastName: string; relation: string; phone: string } | null;
  /** Verified phone that receives SMS: the applicant's own, or the guardian's for minors. */
  contactPhone: string;
  phoneVerified: boolean;
  idSeen?: boolean;
  consents: { privacy: boolean; photoVideo: boolean; smsAnnouncements: boolean };
  healthDeclared?: boolean;
  healthNote?: string | null;
  /** Adults only; for minors the guardian is the person to call. */
  emergency?: { name: string; relation: string; phone: string } | null;
  documents?: PreparedDocument[];
  educationConfirmed?: boolean;
};

export type ApplicationResult = {
  id: number;
  number: string;
  status: ApplicationStatus;
  queueNo: number | null;
};

const trTitle = (s: string) => s.trim().replace(/\s+/g, " ");

async function newNumber(q: Tx): Promise<string> {
  const yy = new Date().getFullYear().toString().slice(2);
  for (;;) {
    const n = `${yy}-${String(randomInt(0, 1_000_000)).padStart(6, "0")}`;
    const hit = await q.query.applications.findFirst({ where: eq(schema.applications.number, n) });
    if (!hit) return n;
  }
}

async function upsertPerson(q: Tx, p: ApplicationInput["person"], channel: "online" | "desk"): Promise<number> {
  const existing = p.tckn
    ? await q.query.persons.findFirst({ where: eq(schema.persons.tckn, p.tckn) })
    : p.foreignIdNo
      ? await q.query.persons.findFirst({ where: eq(schema.persons.foreignIdNo, p.foreignIdNo) })
      : undefined;
  if (existing) {
    // Online applicants must match the record we already hold; staff at the desk has seen the ID and may correct it.
    if (channel === "online" && existing.birthDate && existing.birthDate !== p.birthDate)
      throw new RuleViolation(["identity_mismatch"]);
    await q
      .update(schema.persons)
      .set({
        ...(channel === "desk"
          ? { firstName: trTitle(p.firstName), lastName: trTitle(p.lastName), birthDate: p.birthDate, gender: p.gender }
          : {}),
        phone: p.phone ?? existing.phone,
        email: p.email ?? existing.email,
        neighborhood: p.neighborhood ?? existing.neighborhood,
        address: p.address ?? existing.address,
      })
      .where(eq(schema.persons.id, existing.id));
    return existing.id;
  }
  const [row] = await q
    .insert(schema.persons)
    .values({
      tckn: p.tckn,
      foreignIdNo: p.foreignIdNo ?? null,
      firstName: trTitle(p.firstName),
      lastName: trTitle(p.lastName),
      birthDate: p.birthDate,
      gender: p.gender,
      phone: p.phone,
      email: p.email ?? null,
      neighborhood: p.neighborhood ?? null,
      address: p.address ?? null,
    })
    .returning({ id: schema.persons.id });
  return row.id;
}

async function upsertGuardian(q: Tx, childId: number, g: NonNullable<ApplicationInput["guardian"]>) {
  let guardian = await q.query.persons.findFirst({
    where: and(
      eq(schema.persons.phone, g.phone),
      eq(schema.persons.firstName, trTitle(g.firstName)),
      eq(schema.persons.lastName, trTitle(g.lastName)),
    ),
  });
  if (!guardian) {
    [guardian] = await q
      .insert(schema.persons)
      .values({ firstName: trTitle(g.firstName), lastName: trTitle(g.lastName), phone: g.phone, phoneVerifiedAt: new Date() })
      .returning();
  }
  await q
    .insert(schema.guardianships)
    .values({ guardianId: guardian.id, childId, relation: g.relation })
    .onConflictDoNothing();
  return guardian.id;
}

async function nextQueueNo(q: Tx, groupId: number) {
  const [r] = await q
    .select({ n: sql<number>`coalesce(max(${schema.applications.queueNo}), 0)` })
    .from(schema.applications)
    .where(and(eq(schema.applications.groupId, groupId), eq(schema.applications.status, "waitlist")));
  return Number(r.n) + 1;
}

const inviteDeadline = (g: Group, from = new Date()) => new Date(from.getTime() + g.confirmHours * 3600_000);

export async function createApplication(input: ApplicationInput): Promise<ApplicationResult> {
  const applicant = { birthDate: input.person.birthDate, gender: input.person.gender };
  const minor = isMinor(input.person.birthDate);
  const docs = input.documents ?? [];

  const result = await db.transaction(
    async (tx) => {
      const { g, c, t } = await loadGroup(tx, input.groupId);
      const req = await requirementsFor(g, c, tx);
      const emergency = !minor && req.contact.level !== "off" ? (input.emergency ?? null) : null;
      const pre: RuleError[] = [];
      if (!input.consents.privacy) pre.push("privacy_required");
      if (minor && !input.guardian) pre.push("guardian_required");
      if (input.channel === "desk" && !input.idSeen) pre.push("id_not_seen");
      if (req.health.level === "required" && !input.healthDeclared) pre.push("health");
      if (req.contact.level === "required" && !minor && !emergency) pre.push("contact_required");
      if (req.documents.level === "required" && !docs.length) pre.push("documents_required");
      if (c.educationReq && !input.educationConfirmed) pre.push("education");
      if (!isConfigured(g, c)) pre.push("not_available");
      else if (!windowOpen(t)) pre.push("window");
      pre.push(...personalRuleErrors(applicant, g, c, t));
      if (pre.length) throw new RuleViolation(pre);

      const counts = (await countsFor([g.id], tx)).get(g.id)!;
      const state = groupState(g, c, t, counts);
      if (state === "closed") throw new RuleViolation(["full"]);

      const personId = await upsertPerson(tx, input.person, input.channel);
      const hist = await historyErrors(tx, personId, g, t);
      if (hist.length) throw new RuleViolation(hist);

      const guardianId = minor && input.guardian ? await upsertGuardian(tx, personId, input.guardian) : null;
      if (input.phoneVerified && !minor)
        await tx.update(schema.persons).set({ phoneVerifiedAt: new Date() }).where(eq(schema.persons.id, personId));

      let status: ApplicationStatus;
      let queueNo: number | null = null;
      const lotteryPending = g.placementMethod === "lottery" && !g.lotteryDrawnAt;
      if (lotteryPending) status = "pending";
      else if (counts.seats < (g.capacity ?? 0)) status = input.channel === "desk" ? "enrolled" : "invited";
      else {
        status = "waitlist";
        queueNo = await nextQueueNo(tx, g.id);
      }

      const now = new Date();
      const [app] = await tx
        .insert(schema.applications)
        .values({
          number: await newNumber(tx),
          personId,
          groupId: g.id,
          channel: input.channel,
          enteredBy: input.enteredBy ?? null,
          status,
          queueNo,
          contactPhone: input.contactPhone,
          phoneVerified: input.phoneVerified,
          idSeen: Boolean(input.idSeen),
          guardianId,
          healthDeclared: req.health.level !== "off" && Boolean(input.healthDeclared),
          healthNote: req.health.level !== "off" ? input.healthNote?.trim().slice(0, 500) || null : null,
          emergencyName: emergency?.name ?? null,
          emergencyRelation: emergency?.relation ?? null,
          emergencyPhone: emergency?.phone ?? null,
          educationConfirmed: Boolean(input.educationConfirmed),
          invitedAt: status === "invited" ? now : null,
          inviteExpiresAt: status === "invited" ? inviteDeadline(g, now) : null,
        })
        .returning();
      if (req.documents.level !== "off")
        for (const d of docs)
          await tx.insert(schema.applicationDocuments).values({
            applicationId: app.id, name: d.name, type: d.type, size: d.bytes.length, content: Buffer.from(d.bytes), uploadedBy: input.enteredBy ?? null,
          });
      if (status === "enrolled")
        await tx.insert(schema.enrollments).values({ applicationId: app.id, enrolledAt: now, approvedBy: input.enteredBy ?? null });
      await tx.insert(schema.consents).values({
        personId,
        applicationId: app.id,
        privacyAck: input.consents.privacy,
        photoVideo: input.consents.photoVideo,
        smsAnnouncements: input.consents.smsAnnouncements,
        channel: input.channel,
      });
      return { id: app.id, number: app.number, status, queueNo };
    },
    { behavior: "immediate" },
  );

  await notifyApplication(result.id, "application_received");
  if (result.status === "invited") await notifyApplication(result.id, "invite");
  if (result.status === "enrolled") await notifyApplication(result.id, "enrolled");
  return result;
}

/** Wraps createApplication and attaches alternatives when a rule fails. */
export async function tryCreateApplication(input: ApplicationInput) {
  try {
    return { ok: true as const, result: await createApplication(input) };
  } catch (e) {
    if (e instanceof RuleViolation) {
      const person = input.person.tckn
        ? await db.query.persons.findFirst({ where: eq(schema.persons.tckn, input.person.tckn) })
        : null;
      const suggestions = await suggestGroups(
        { birthDate: input.person.birthDate, gender: input.person.gender },
        input.groupId,
        person?.id,
      ).catch(() => []);
      return { ok: false as const, errors: e.errors, suggestions };
    }
    throw e;
  }
}

// ---- Status changes -----------------------------------------------------------------------

export const STATUS_LABEL_TR: Record<ApplicationStatus, string> = {
  pending: "Ön kayıt",
  principal: "Asil",
  waitlist: "Yedek",
  invited: "Davet edildi",
  enrolled: "Kesin kayıt",
  cancelled: "İptal",
  rejected: "Red",
};

export const CANCEL_REASONS = [
  "Vatandaş vazgeçti",
  "Kesin kayda gelmedi",
  "Uygunluk şartını sağlamıyor",
  "Mükerrer başvuru",
  "Grup kapatıldı",
  "Diğer",
] as const;

async function renumberWaitlist(q: Tx, groupId: number) {
  const rows = await q
    .select({ id: schema.applications.id })
    .from(schema.applications)
    .where(and(eq(schema.applications.groupId, groupId), eq(schema.applications.status, "waitlist")))
    .orderBy(asc(schema.applications.queueNo), asc(schema.applications.id));
  for (let i = 0; i < rows.length; i++)
    await q.update(schema.applications).set({ queueNo: i + 1 }).where(eq(schema.applications.id, rows[i].id));
}

/** Fills free seats from the waitlist in order. Returns the invited application ids. */
async function promoteFromWaitlist(q: Tx, groupId: number): Promise<number[]> {
  const g = (await q.query.groups.findFirst({ where: eq(schema.groups.id, groupId) }))!;
  if (g.placementMethod === "lottery" && !g.lotteryDrawnAt) return [];
  const counts = (await countsFor([groupId], q)).get(groupId)!;
  let free = (g.capacity ?? 0) - counts.seats;
  const invited: number[] = [];
  if (free <= 0) return invited;
  const next = await q
    .select()
    .from(schema.applications)
    .where(and(eq(schema.applications.groupId, groupId), eq(schema.applications.status, "waitlist")))
    .orderBy(asc(schema.applications.queueNo))
    .limit(free);
  const now = new Date();
  for (const a of next) {
    await q
      .update(schema.applications)
      .set({ status: "invited", queueNo: null, invitedAt: now, inviteExpiresAt: inviteDeadline(g, now) })
      .where(eq(schema.applications.id, a.id));
    invited.push(a.id);
    free--;
  }
  await renumberWaitlist(q, groupId);
  return invited;
}

async function getApp(q: Tx | typeof db, id: number) {
  const a = await q.query.applications.findFirst({ where: eq(schema.applications.id, id) });
  if (!a) throw new Error("Başvuru bulunamadı");
  return a;
}

export async function cancelApplication(id: number, by: number | null, reason: string) {
  const invited = await db.transaction(
    async (tx) => {
      const a = await getApp(tx, id);
      if (!ACTIVE_STATUSES.includes(a.status)) return [];
      await tx
        .update(schema.applications)
        .set({ status: "cancelled", queueNo: null, cancelReason: reason, cancelledAt: new Date(), cancelledBy: by })
        .where(eq(schema.applications.id, id));
      if (a.status === "enrolled")
        await tx
          .update(schema.enrollments)
          .set({ status: "dropped", exitReason: reason })
          .where(eq(schema.enrollments.applicationId, id));
      if (a.status === "waitlist") await renumberWaitlist(tx, a.groupId);
      return SEAT_STATUSES.includes(a.status) ? promoteFromWaitlist(tx, a.groupId) : [];
    },
    { behavior: "immediate" },
  );
  await notifyApplication(id, "cancelled");
  for (const a of invited) await notifyApplication(a, "waitlist_call");
}

/** Staff marks an application as principal (asil). Requires a free seat. */
export async function makePrincipal(id: number) {
  await db.transaction(
    async (tx) => {
      const a = await getApp(tx, id);
      if (!["pending", "waitlist"].includes(a.status)) return;
      const g = (await tx.query.groups.findFirst({ where: eq(schema.groups.id, a.groupId) }))!;
      const counts = (await countsFor([g.id], tx)).get(g.id)!;
      if (counts.seats >= (g.capacity ?? 0)) throw new RuleViolation(["full"]);
      await tx.update(schema.applications).set({ status: "principal", queueNo: null }).where(eq(schema.applications.id, id));
      if (a.status === "waitlist") await renumberWaitlist(tx, a.groupId);
    },
    { behavior: "immediate" },
  );
}

/** Sends (or re-sends) the final-registration invite to a principal or invited applicant. */
export async function inviteApplication(id: number) {
  const a = await getApp(db, id);
  if (!["principal", "invited"].includes(a.status)) return false;
  const g = (await db.query.groups.findFirst({ where: eq(schema.groups.id, a.groupId) }))!;
  const now = new Date();
  await db
    .update(schema.applications)
    .set({ status: "invited", invitedAt: now, inviteExpiresAt: inviteDeadline(g, now) })
    .where(eq(schema.applications.id, id));
  await notifyApplication(id, "invite");
  return true;
}

/** Final registration at the center (kesin kayıt). */
export async function enrollApplication(id: number, by: number | null) {
  const ok = await db.transaction(
    async (tx) => {
      const a = await getApp(tx, id);
      if (!["principal", "invited"].includes(a.status)) return false;
      await tx
        .update(schema.applications)
        .set({ status: "enrolled", idSeen: true, inviteExpiresAt: null })
        .where(eq(schema.applications.id, id));
      await tx
        .insert(schema.enrollments)
        .values({ applicationId: id, enrolledAt: new Date(), approvedBy: by })
        .onConflictDoNothing();
      return true;
    },
    { behavior: "immediate" },
  );
  if (ok) await notifyApplication(id, "enrolled");
  return ok;
}

/** Invites that ran past their deadline drop out and the seat moves to the next waitlisted person. */
export async function expireInvites(now = new Date()) {
  const expired = await db
    .select({ id: schema.applications.id })
    .from(schema.applications)
    .where(and(eq(schema.applications.status, "invited"), lt(schema.applications.inviteExpiresAt, now)));
  for (const e of expired) await cancelApplication(e.id, null, "Kesin kayda gelmedi");
  return expired.length;
}

/**
 * Lottery: run once after the application window closes. The shuffle seed, time and user are stored;
 * winners are invited, the rest become waitlisted in draw order.
 */
export async function drawLottery(groupId: number, by: number, now = new Date()) {
  const invited = await db.transaction(
    async (tx) => {
      const { g, t } = await loadGroup(tx, groupId);
      if (g.placementMethod !== "lottery" || g.lotteryDrawnAt) throw new RuleViolation(["lottery_done"]);
      if (now < t.applyClosesAt) throw new RuleViolation(["lottery_not_ready"]);
      const pending = await tx
        .select()
        .from(schema.applications)
        .where(and(eq(schema.applications.groupId, groupId), eq(schema.applications.status, "pending")))
        .orderBy(asc(schema.applications.id));
      const seed = randomBytes(16).toString("hex");
      // Fisher-Yates with a CSPRNG; the seed is recorded for the audit trail.
      const order = [...pending];
      for (let i = order.length - 1; i > 0; i--) {
        const j = randomInt(0, i + 1);
        [order[i], order[j]] = [order[j], order[i]];
      }
      const counts = (await countsFor([groupId], tx)).get(groupId)!;
      let free = Math.max(0, (g.capacity ?? 0) - counts.seats);
      const winners: number[] = [];
      let q = (await nextQueueNo(tx, groupId)) - 1;
      for (let i = 0; i < order.length; i++) {
        const a = order[i];
        if (free > 0) {
          await tx
            .update(schema.applications)
            .set({ status: "invited", lotteryRank: i + 1, invitedAt: now, inviteExpiresAt: inviteDeadline(g, now) })
            .where(eq(schema.applications.id, a.id));
          winners.push(a.id);
          free--;
        } else {
          await tx
            .update(schema.applications)
            .set({ status: "waitlist", lotteryRank: i + 1, queueNo: ++q })
            .where(eq(schema.applications.id, a.id));
        }
      }
      await tx
        .update(schema.groups)
        .set({ lotteryDrawnAt: now, lotteryDrawnBy: by, lotterySeed: seed })
        .where(eq(schema.groups.id, groupId));
      return { winners, total: order.length };
    },
    { behavior: "immediate" },
  );
  for (const a of invited.winners) await notifyApplication(a, "invite");
  return invited;
}

// ---- Notifications --------------------------------------------------------------------------

const fmtDate = (d: Date) =>
  d.toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Istanbul" });
const fmtTime = (d: Date) => d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

export async function notifyApplication(id: number, key: string) {
  const a = await getApp(db, id);
  const { g, c, center } = await loadGroup(db, a.groupId);
  const person = (await db.query.persons.findFirst({ where: eq(schema.persons.id, a.personId) }))!;
  const durum =
    a.status === "waitlist" ? `Yedek ${a.queueNo}` : a.status === "invited" ? "Asil" : STATUS_LABEL_TR[a.status];
  await sendTemplated(
    key,
    {
      ad: person.firstName,
      kurs: c.nameTr,
      gun: formatDays(g.days, "tr"),
      saat: g.startTime ? `${g.startTime}-${g.endTime}` : "",
      no: a.number,
      durum,
      merkez: center?.name ?? "",
      merkez_tel: center?.phone ?? "",
      son_tarih: a.inviteExpiresAt ? fmtDate(a.inviteExpiresAt) : "",
      son_saat: a.inviteExpiresAt ? fmtTime(a.inviteExpiresAt) : "",
    },
    {
      phone: a.contactPhone,
      personId: a.personId,
      applicationId: a.id,
      directorateId: c.directorateId,
    },
  );
}

export { type ApplicationStatus };
