import "server-only";
import { and, asc, desc, eq, gte, inArray, like, lte, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { ApplicationStatus } from "@/db/schema";

export type AppFilters = {
  groupIds: number[];
  status?: string;
  channel?: string;
  from?: string;
  to?: string;
  q?: string;
};

const STATUS_ORDER = sql`case ${schema.applications.status}
  when 'enrolled' then 1 when 'invited' then 2 when 'principal' then 3 when 'pending' then 4
  when 'waitlist' then 5 when 'cancelled' then 6 else 7 end`;

/** Applications for the given (already scoped) groups. Callers must pass only groups the user may see. */
export async function queryApplications(f: AppFilters) {
  if (!f.groupIds.length) return [];
  const conds = [inArray(schema.applications.groupId, f.groupIds)];
  if (f.status) conds.push(eq(schema.applications.status, f.status as ApplicationStatus));
  if (f.channel === "online" || f.channel === "desk") conds.push(eq(schema.applications.channel, f.channel));
  if (f.from) conds.push(gte(schema.applications.createdAt, new Date(`${f.from}T00:00:00+03:00`)));
  if (f.to) conds.push(lte(schema.applications.createdAt, new Date(`${f.to}T23:59:59+03:00`)));
  if (f.q) {
    const q = `%${f.q.trim().toLocaleLowerCase("tr")}%`;
    const qRaw = `%${f.q.trim()}%`;
    conds.push(
      or(
        like(sql`lower(${schema.persons.firstName} || ' ' || ${schema.persons.lastName})`, q),
        like(sql`(${schema.persons.firstName} || ' ' || ${schema.persons.lastName})`, qRaw),
        like(schema.persons.tckn, qRaw),
        like(schema.applications.number, qRaw),
        like(schema.applications.contactPhone, `%${f.q.replace(/\D/g, "") || "x"}%`),
      )!,
    );
  }
  return db
    .select({ a: schema.applications, p: schema.persons })
    .from(schema.applications)
    .innerJoin(schema.persons, eq(schema.persons.id, schema.applications.personId))
    .where(and(...conds))
    .orderBy(STATUS_ORDER, asc(schema.applications.queueNo), desc(schema.applications.createdAt))
    .limit(2000);
}
