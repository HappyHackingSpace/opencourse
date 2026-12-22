import "server-only";
import { randomBytes } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import QRCode from "qrcode";
import { db, schema } from "@/db";
import { lessonDates } from "./attendance";

/** Unambiguous base32 (no 0/O/1/I) so the code can be read aloud or typed from paper. */
export function newVerifyCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(12);
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
}

export async function nextCertNumber(year: number) {
  const [r] = await db
    .select({ n: sql<number>`count(*)` })
    .from(schema.certificates)
    .where(sql`${schema.certificates.number} like ${`BGL-${year}-%`}`);
  return (offset: number) => `BGL-${year}-${String(Number(r.n) + offset + 1).padStart(5, "0")}`;
}

export const verifyUrl = (code: string) => `${process.env.PUBLIC_BASE_URL ?? "http://localhost:3217"}/tr/certificate/${code}`;

export async function enrollmentsForGroup(groupId: number) {
  return db
    .select({
      enrollmentId: schema.enrollments.id,
      status: schema.enrollments.status,
      exitReason: schema.enrollments.exitReason,
      firstName: schema.persons.firstName,
      lastName: schema.persons.lastName,
      personId: schema.persons.id,
      applicationId: schema.applications.id,
      contactPhone: schema.applications.contactPhone,
      certId: schema.certificates.id,
      certNumber: schema.certificates.number,
      verifyCode: schema.certificates.verifyCode,
      issuedAt: schema.certificates.issuedAt,
    })
    .from(schema.enrollments)
    .innerJoin(schema.applications, eq(schema.applications.id, schema.enrollments.applicationId))
    .innerJoin(schema.persons, eq(schema.persons.id, schema.applications.personId))
    .leftJoin(schema.certificates, eq(schema.certificates.enrollmentId, schema.enrollments.id))
    .where(eq(schema.applications.groupId, groupId))
    .orderBy(asc(schema.persons.firstName), asc(schema.persons.lastName));
}

export type PrintableCert = {
  id: number;
  number: string;
  verifyCode: string;
  issuedAt: Date;
  type: string;
  fullName: string;
  course: string;
  directorate: string;
  center: string | null;
  classesStart: string;
  classesEnd: string;
  hours: number | null;
  qrSvg: string;
  directorateId: number;
  groupId: number;
};

export async function printableCerts(where: { ids?: number[]; groupId?: number }): Promise<PrintableCert[]> {
  const rows = await db
    .select({
      c: schema.certificates,
      first: schema.persons.firstName,
      last: schema.persons.lastName,
      course: schema.courses.nameTr,
      directorate: schema.directorates.nameTr,
      directorateId: schema.directorates.id,
      center: schema.centers.name,
      g: schema.groups,
      t: schema.terms,
    })
    .from(schema.certificates)
    .innerJoin(schema.enrollments, eq(schema.enrollments.id, schema.certificates.enrollmentId))
    .innerJoin(schema.applications, eq(schema.applications.id, schema.enrollments.applicationId))
    .innerJoin(schema.groups, eq(schema.groups.id, schema.applications.groupId))
    .innerJoin(schema.terms, eq(schema.terms.id, schema.groups.termId))
    .innerJoin(schema.courses, eq(schema.courses.id, schema.certificates.courseId))
    .innerJoin(schema.directorates, eq(schema.directorates.id, schema.courses.directorateId))
    .innerJoin(schema.persons, eq(schema.persons.id, schema.certificates.personId))
    .leftJoin(schema.centers, eq(schema.centers.id, schema.groups.centerId))
    .where(
      and(
        where.ids ? inArray(schema.certificates.id, where.ids.length ? where.ids : [-1]) : undefined,
        where.groupId ? eq(schema.groups.id, where.groupId) : undefined,
      ),
    )
    .orderBy(asc(schema.persons.firstName));
  return Promise.all(
    rows.map(async (r) => {
      const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
      const perLesson = r.g.startTime && r.g.endTime ? (toMin(r.g.endTime) - toMin(r.g.startTime)) / 60 : null;
      const lessons = lessonDates({ days: r.g.days, classesStart: r.t.classesStart, classesEnd: r.t.classesEnd }).length;
      return {
        id: r.c.id,
        number: r.c.number,
        verifyCode: r.c.verifyCode,
        issuedAt: r.c.issuedAt,
        type: r.c.type,
        fullName: `${r.first} ${r.last}`,
        course: r.course,
        directorate: r.directorate,
        directorateId: r.directorateId,
        groupId: r.g.id,
        center: r.center,
        classesStart: r.t.classesStart,
        classesEnd: r.t.classesEnd,
        hours: perLesson && lessons ? Math.round(perLesson * lessons) : null,
        qrSvg: await QRCode.toString(verifyUrl(r.c.verifyCode), { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#1d2629", light: "#0000" } }),
      };
    }),
  );
}
