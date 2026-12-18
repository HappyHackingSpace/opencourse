import "server-only";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getCitizenPhone } from "./auth";

/** Applications made with the phone in the citizen session, children included. */
export async function myApplications() {
  const phone = await getCitizenPhone();
  if (!phone) return null;
  const apps = await db
    .select({ a: schema.applications, p: schema.persons, g: schema.groups, c: schema.courses, ce: schema.centers, t: schema.terms })
    .from(schema.applications)
    .innerJoin(schema.persons, eq(schema.persons.id, schema.applications.personId))
    .innerJoin(schema.groups, eq(schema.groups.id, schema.applications.groupId))
    .innerJoin(schema.courses, eq(schema.courses.id, schema.groups.courseId))
    .innerJoin(schema.terms, eq(schema.terms.id, schema.groups.termId))
    .leftJoin(schema.centers, eq(schema.centers.id, schema.groups.centerId))
    .where(eq(schema.applications.contactPhone, phone))
    .orderBy(desc(schema.applications.createdAt));
  return { phone, apps };
}

