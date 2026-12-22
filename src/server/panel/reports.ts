import "server-only";
import { and, eq, gte, inArray, lte, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { scopeOf, type StaffUser } from "@/server/auth";
import { ageOn, todayIso } from "@/domain/age";

const AGE_BANDS: [string, number, number][] = [
  ["0-6", 0, 6],
  ["7-12", 7, 12],
  ["13-17", 13, 17],
  ["18-29", 18, 29],
  ["30-44", 30, 44],
  ["45-59", 45, 59],
  ["60+", 60, 200],
];

export type Bar = { label: string; value: number; extra?: string };

function scopeConds(user: StaffUser, termId?: number): SQL[] {
  const c: SQL[] = [];
  const s = scopeOf(user);
  if (s !== null) c.push(eq(schema.courses.directorateId, s));
  if (termId) c.push(eq(schema.groups.termId, termId));
  return c;
}

async function rows(user: StaffUser, termId?: number) {
  return db
    .select({
      appId: schema.applications.id,
      status: schema.applications.status,
      channel: schema.applications.channel,
      createdAt: schema.applications.createdAt,
      groupId: schema.groups.id,
      capacity: schema.groups.capacity,
      groupLabel: schema.groups.label,
      course: schema.courses.nameTr,
      center: schema.centers.name,
      classesStart: schema.terms.classesStart,
      birthDate: schema.persons.birthDate,
      gender: schema.persons.gender,
      neighborhood: schema.persons.neighborhood,
      enrollmentStatus: schema.enrollments.status,
    })
    .from(schema.applications)
    .innerJoin(schema.groups, eq(schema.groups.id, schema.applications.groupId))
    .innerJoin(schema.courses, eq(schema.courses.id, schema.groups.courseId))
    .innerJoin(schema.terms, eq(schema.terms.id, schema.groups.termId))
    .innerJoin(schema.persons, eq(schema.persons.id, schema.applications.personId))
    .leftJoin(schema.centers, eq(schema.centers.id, schema.groups.centerId))
    .leftJoin(schema.enrollments, eq(schema.enrollments.applicationId, schema.applications.id))
    .where(and(...scopeConds(user, termId)));
}

const tally = <T,>(list: T[], key: (x: T) => string) => {
  const m = new Map<string, number>();
  for (const x of list) m.set(key(x), (m.get(key(x)) ?? 0) + 1);
  return m;
};

export async function termReport(user: StaffUser, termId?: number) {
  const r = await rows(user, termId);
  const groupsQ = await db
    .select({
      id: schema.groups.id,
      label: schema.groups.label,
      capacity: schema.groups.capacity,
      waitlistLimit: schema.groups.waitlistLimit,
      course: schema.courses.nameTr,
      center: schema.centers.name,
    })
    .from(schema.groups)
    .innerJoin(schema.courses, eq(schema.courses.id, schema.groups.courseId))
    .leftJoin(schema.centers, eq(schema.centers.id, schema.groups.centerId))
    .where(and(...scopeConds(user, termId), sql`${schema.groups.capacity} is not null`));

  const seat = new Set(["principal", "invited", "enrolled"]);
  const occupancy = groupsQ
    .map((g) => {
      const mine = r.filter((x) => x.groupId === g.id);
      return {
        groupId: g.id,
        label: [g.course, g.center, g.label].filter(Boolean).join(" · "),
        capacity: g.capacity ?? 0,
        seats: mine.filter((x) => seat.has(x.status)).length,
        waitlist: mine.filter((x) => x.status === "waitlist").length,
        pending: mine.filter((x) => x.status === "pending").length,
      };
    })
    .sort((a, b) => b.seats / (b.capacity || 1) - a.seats / (a.capacity || 1));

  const enrolledEver = r.filter((x) => x.enrollmentStatus != null);
  const dropped = enrolledEver.filter((x) => x.enrollmentStatus === "dropped" || x.enrollmentStatus === "removed").length;
  const cancelled = r.filter((x) => x.status === "cancelled").length;
  const people = r.filter((x) => x.status !== "cancelled" && x.status !== "rejected");

  const ageBands = AGE_BANDS.map(([label, lo, hi]) => ({
    label,
    value: people.filter((x) => {
      if (!x.birthDate) return false;
      const a = ageOn(x.birthDate, x.classesStart);
      return a >= lo && a <= hi;
    }).length,
  }));
  const gender = [
    { label: "Kadın", value: people.filter((x) => x.gender === "K").length },
    { label: "Erkek", value: people.filter((x) => x.gender === "E").length },
  ];
  const hoods = [...tally(people, (x) => x.neighborhood || "Belirtilmemiş")]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 12);
  const channel = [
    { label: "Online", value: r.filter((x) => x.channel === "online").length },
    { label: "Masa", value: r.filter((x) => x.channel === "desk").length },
  ];
  const capacity = occupancy.reduce((s, g) => s + g.capacity, 0);
  const seats = occupancy.reduce((s, g) => s + g.seats, 0);
  const statusCounts = Object.fromEntries(tally(r, (x) => x.status));

  return {
    totals: {
      applications: r.length,
      active: people.length,
      enrolled: enrolledEver.length,
      completed: enrolledEver.filter((x) => x.enrollmentStatus === "completed").length,
      cancelled,
      dropped,
      waitlist: occupancy.reduce((s, g) => s + g.waitlist, 0),
      capacity,
      seats,
      occupancyRate: capacity ? seats / capacity : 0,
      dropoutRate: enrolledEver.length ? dropped / enrolledEver.length : 0,
      cancelRate: r.length ? cancelled / r.length : 0,
    },
    statusCounts,
    occupancy,
    ageBands,
    gender,
    hoods,
    channel,
  };
}

export type TermReport = Awaited<ReturnType<typeof termReport>>;

/** "Cep Başkan" daily summary: today's numbers, no names. */
export async function dailySummary(user: StaffUser) {
  const start = new Date(`${todayIso()}T00:00:00+03:00`);
  const end = new Date(start.getTime() + 86400_000);
  const scope = scopeConds(user);
  const today = await db
    .select({ channel: schema.applications.channel, n: sql<number>`count(*)` })
    .from(schema.applications)
    .innerJoin(schema.groups, eq(schema.groups.id, schema.applications.groupId))
    .innerJoin(schema.courses, eq(schema.courses.id, schema.groups.courseId))
    .where(and(...scope, gte(schema.applications.createdAt, start), lte(schema.applications.createdAt, end)))
    .groupBy(schema.applications.channel);
  const expiring = await db
    .select({ n: sql<number>`count(*)` })
    .from(schema.applications)
    .innerJoin(schema.groups, eq(schema.groups.id, schema.applications.groupId))
    .innerJoin(schema.courses, eq(schema.courses.id, schema.groups.courseId))
    .where(
      and(
        ...scope,
        eq(schema.applications.status, "invited"),
        lte(schema.applications.inviteExpiresAt, new Date(Date.now() + 24 * 3600_000)),
      ),
    );
  const enrolledToday = await db
    .select({ n: sql<number>`count(*)` })
    .from(schema.enrollments)
    .innerJoin(schema.applications, eq(schema.applications.id, schema.enrollments.applicationId))
    .innerJoin(schema.groups, eq(schema.groups.id, schema.applications.groupId))
    .innerJoin(schema.courses, eq(schema.courses.id, schema.groups.courseId))
    .where(and(...scope, gte(schema.enrollments.enrolledAt, start), lte(schema.enrollments.enrolledAt, end)));
  const s = scopeOf(user);
  const sms = await db
    .select({ n: sql<number>`count(*)` })
    .from(schema.smsMessages)
    .where(
      and(
        gte(schema.smsMessages.createdAt, start),
        inArray(schema.smsMessages.status, ["sent", "delivered"]),
        s !== null ? eq(schema.smsMessages.directorateId, s) : undefined,
      ),
    );
  const online = Number(today.find((t) => t.channel === "online")?.n ?? 0);
  const desk = Number(today.find((t) => t.channel === "desk")?.n ?? 0);
  return {
    date: start,
    applications: online + desk,
    online,
    desk,
    enrolled: Number(enrolledToday[0]?.n ?? 0),
    expiringInvites: Number(expiring[0]?.n ?? 0),
    smsSent: Number(sms[0]?.n ?? 0),
  };
}

export async function termsList() {
  return db.select().from(schema.terms).orderBy(schema.terms.classesStart);
}
