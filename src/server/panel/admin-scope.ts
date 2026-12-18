import "server-only";
import { and, asc, eq, inArray, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { scopeOf, type StaffUser } from "@/server/auth";

export type ScopedGroup = {
  id: number;
  label: string | null;
  days: number[];
  startTime: string | null;
  endTime: string | null;
  capacity: number | null;
  courseId: number;
  courseName: string;
  absenceLimit: number;
  directorateId: number;
  centerId: number | null;
  centerName: string | null;
  termId: number;
  termName: string;
  termActive: boolean;
  classesStart: string;
  classesEnd: string;
};

/** Groups the user may work with: instructors only their own groups, others their directorate (or all). */
export async function scopedGroups(user: StaffUser, extra?: SQL): Promise<ScopedGroup[]> {
  const conds: SQL[] = [];
  const scope = scopeOf(user);
  if (scope !== null) conds.push(eq(schema.courses.directorateId, scope));
  if (user.role === "instructor") {
    const links = user.instructorId
      ? await db
          .select({ g: schema.groupInstructors.groupId })
          .from(schema.groupInstructors)
          .where(eq(schema.groupInstructors.instructorId, user.instructorId))
      : [];
    if (!links.length) return [];
    conds.push(inArray(schema.groups.id, links.map((l) => l.g)));
  }
  if (extra) conds.push(extra);
  const rows = await db
    .select({
      id: schema.groups.id,
      label: schema.groups.label,
      days: schema.groups.days,
      startTime: schema.groups.startTime,
      endTime: schema.groups.endTime,
      capacity: schema.groups.capacity,
      courseId: schema.courses.id,
      courseName: schema.courses.nameTr,
      absenceLimit: schema.courses.absenceLimit,
      directorateId: schema.courses.directorateId,
      centerId: schema.groups.centerId,
      centerName: schema.centers.name,
      termId: schema.terms.id,
      termName: schema.terms.name,
      termActive: schema.terms.active,
      classesStart: schema.terms.classesStart,
      classesEnd: schema.terms.classesEnd,
    })
    .from(schema.groups)
    .innerJoin(schema.courses, eq(schema.courses.id, schema.groups.courseId))
    .innerJoin(schema.terms, eq(schema.terms.id, schema.groups.termId))
    .leftJoin(schema.centers, eq(schema.centers.id, schema.groups.centerId))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(asc(schema.terms.classesStart), asc(schema.courses.nameTr), asc(schema.groups.id));
  return rows;
}

export async function scopedGroup(user: StaffUser, groupId: number) {
  const [g] = await scopedGroups(user, eq(schema.groups.id, groupId));
  return g ?? null;
}

export const groupTitle = (g: Pick<ScopedGroup, "courseName" | "label" | "centerName">) =>
  [g.courseName, g.centerName, g.label].filter(Boolean).join(" · ");

export const maskPhoneLast4 = (p: string) => `*** *** ${p.slice(-4, -2)} ${p.slice(-2)}`;
