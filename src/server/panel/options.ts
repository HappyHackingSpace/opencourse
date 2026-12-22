import "server-only";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { scopeOf, type StaffUser } from "@/server/auth";
import { scopedDirectorates } from "./scope";

export async function courseFormOptions(user: StaffUser) {
  const categories = await db.select().from(schema.categories).orderBy(asc(schema.categories.sortOrder));
  const dirs = await scopedDirectorates(user);
  return {
    categories: categories.map((c) => ({ id: c.id, name: c.nameTr })),
    directorates: dirs.map((d) => ({ id: d.id, name: d.nameTr })),
    fixedDirectorate: scopeOf(user) !== null,
  };
}

export async function groupFormOptions(user: StaffUser, directorateId: number) {
  void user;
  const centers = await db.select().from(schema.centers).where(eq(schema.centers.active, true)).orderBy(asc(schema.centers.name));
  const instructors = await db
    .select()
    .from(schema.instructors)
    .where(eq(schema.instructors.directorateId, directorateId))
    .orderBy(asc(schema.instructors.fullName));
  const terms = await db.select().from(schema.terms).orderBy(asc(schema.terms.applyOpensAt));
  return {
    // Own directorate's centers first; shared venues (e.g. a children's house) can still be picked.
    centers: centers
      .sort((a, b) => Number(b.directorateId === directorateId) - Number(a.directorateId === directorateId))
      .map((c) => ({ id: c.id, name: c.name, own: c.directorateId === directorateId })),
    instructors: instructors.map((i) => ({ id: i.id, name: i.fullName, branches: i.branches })),
    terms: terms.map((t) => ({ id: t.id, name: t.name })),
  };
}
