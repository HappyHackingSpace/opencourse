import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { AttendanceStatus } from "@/db/schema";
import { todayIso } from "@/domain/age";
import type { ScopedGroup } from "./admin-scope";

export type Trainee = {
  personId: number;
  applicationId: number;
  enrollmentId: number;
  enrollmentStatus: (typeof schema.enrollments.$inferSelect)["status"];
  firstName: string;
  lastName: string;
  contactPhone: string;
  healthNote: string | null;
  emergencyName: string | null;
  emergencyRelation: string | null;
  emergencyPhone: string | null;
  absenceWarnedAt: Date | null;
};

/** Enrolled trainees of a group (active and completed; removed or dropped people no longer appear on the roll). */
export async function traineesOf(groupId: number, includeInactive = false): Promise<Trainee[]> {
  const rows = await db
    .select({
      personId: schema.persons.id,
      applicationId: schema.applications.id,
      enrollmentId: schema.enrollments.id,
      enrollmentStatus: schema.enrollments.status,
      firstName: schema.persons.firstName,
      lastName: schema.persons.lastName,
      contactPhone: schema.applications.contactPhone,
      healthNote: schema.applications.healthNote,
      emergencyName: schema.applications.emergencyName,
      emergencyRelation: schema.applications.emergencyRelation,
      emergencyPhone: schema.applications.emergencyPhone,
      absenceWarnedAt: schema.enrollments.absenceWarnedAt,
    })
    .from(schema.enrollments)
    .innerJoin(schema.applications, eq(schema.applications.id, schema.enrollments.applicationId))
    .innerJoin(schema.persons, eq(schema.persons.id, schema.applications.personId))
    .where(
      and(
        eq(schema.applications.groupId, groupId),
        includeInactive ? undefined : inArray(schema.enrollments.status, ["active", "completed"]),
      ),
    )
    .orderBy(asc(schema.persons.firstName), asc(schema.persons.lastName));
  return rows;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const weekday = (isoDate: string) => {
  const d = new Date(`${isoDate}T12:00:00Z`);
  return ((d.getUTCDay() + 6) % 7) + 1;
};

/** All lesson dates of a group within its term, based on its weekdays. */
export function lessonDates(g: Pick<ScopedGroup, "days" | "classesStart" | "classesEnd">): string[] {
  if (!g.days.length) return [];
  const out: string[] = [];
  const end = new Date(`${g.classesEnd}T12:00:00Z`);
  for (let d = new Date(`${g.classesStart}T12:00:00Z`); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const s = iso(d);
    if (g.days.includes(weekday(s))) out.push(s);
  }
  return out;
}

/** Quick-pick dates: the lessons around today, or the first/last ones when the term is not running. */
export function suggestedDates(g: Pick<ScopedGroup, "days" | "classesStart" | "classesEnd">): string[] {
  const all = lessonDates(g);
  const today = todayIso();
  if (!all.length) return [today];
  const past = all.filter((d) => d <= today);
  if (!past.length) return all.slice(0, 3);
  const next = all.find((d) => d > today);
  return [...past.slice(-3), ...(next ? [next] : [])];
}

export async function attendanceFor(groupId: number, date: string) {
  const rows = await db
    .select()
    .from(schema.attendance)
    .where(and(eq(schema.attendance.groupId, groupId), eq(schema.attendance.lessonDate, date)));
  return new Map(rows.map((r) => [r.personId, r.status]));
}

export async function absenceCounts(groupId: number) {
  const rows = await db
    .select({ personId: schema.attendance.personId, n: sql<number>`count(*)` })
    .from(schema.attendance)
    .where(and(eq(schema.attendance.groupId, groupId), eq(schema.attendance.status, "absent")))
    .groupBy(schema.attendance.personId);
  return new Map(rows.map((r) => [r.personId, Number(r.n)]));
}

export async function matrix(groupId: number) {
  const rows = await db
    .select({ personId: schema.attendance.personId, date: schema.attendance.lessonDate, status: schema.attendance.status })
    .from(schema.attendance)
    .where(eq(schema.attendance.groupId, groupId))
    .orderBy(asc(schema.attendance.lessonDate));
  const dates = [...new Set(rows.map((r) => r.date))];
  const cells = new Map<string, AttendanceStatus>();
  for (const r of rows) cells.set(`${r.personId}|${r.date}`, r.status);
  return { dates, cells };
}
