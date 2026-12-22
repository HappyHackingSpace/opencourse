import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { dayParts, type DayPart } from "@/domain/schedule";
import { pick, type Locale } from "@/i18n/config";
import { countsFor, effectiveAge, effectiveGender, groupState, type GroupState } from "./enrollment";
import { loadRules, resolveFor, toPublicRequirements } from "./requirements";
import { localText } from "@/domain/requirements";

type Row = {
  g: typeof schema.groups.$inferSelect;
  c: typeof schema.courses.$inferSelect;
  t: typeof schema.terms.$inferSelect;
  cat: typeof schema.categories.$inferSelect;
  d: typeof schema.directorates.$inferSelect;
  ce: typeof schema.centers.$inferSelect | null;
};

export type PublicGroup = {
  id: number;
  label: string | null;
  days: number[];
  daysNote: string | null;
  start: string | null;
  end: string | null;
  ageMin: number | null;
  ageMax: number | null;
  gender: "K" | "E" | "mixed";
  capacity: number | null;
  seatsLeft: number;
  waitlist: number;
  waitlistLimit: number;
  lottery: boolean;
  state: GroupState;
  center: { id: number; code: string; name: string } | null;
  instructors: string[];
  termName: string;
  applyOpensAt: Date;
  applyClosesAt: Date;
  classesStart: string;
  classesEnd: string;
};

export type CourseCard = {
  key: string;
  courseId: number;
  name: string;
  category: { slug: string; name: string; icon: string; color: string };
  directorate: { code: string; short: string; name: string; color: string | null };
  theme: { color: string; icon: string };
  center: { code: string; name: string } | null;
  groups: PublicGroup[];
  state: GroupState;
  ageMin: number | null;
  ageMax: number | null;
  gender: "K" | "E" | "mixed";
};

const STATE_RANK: Record<GroupState, number> = { open: 0, waitlist: 1, soon: 2, closed: 3 };
export const bestState = (states: GroupState[]): GroupState =>
  states.length ? states.reduce((a, b) => (STATE_RANK[b] < STATE_RANK[a] ? b : a)) : "soon";

async function loadRows(where?: ReturnType<typeof and>) {
  return db
    .select({ g: schema.groups, c: schema.courses, t: schema.terms, cat: schema.categories, d: schema.directorates, ce: schema.centers })
    .from(schema.groups)
    .innerJoin(schema.courses, eq(schema.courses.id, schema.groups.courseId))
    .innerJoin(schema.terms, eq(schema.terms.id, schema.groups.termId))
    .innerJoin(schema.categories, eq(schema.categories.id, schema.courses.categoryId))
    .innerJoin(schema.directorates, eq(schema.directorates.id, schema.courses.directorateId))
    .leftJoin(schema.centers, eq(schema.centers.id, schema.groups.centerId))
    .where(
      and(
        eq(schema.terms.active, true),
        eq(schema.courses.published, true),
        eq(schema.groups.published, true),
        eq(schema.directorates.active, true),
        where,
      ),
    )
    .orderBy(asc(schema.categories.sortOrder), asc(schema.courses.nameTr), asc(schema.groups.startTime));
}

async function instructorsFor(groupIds: number[]) {
  const map = new Map<number, string[]>();
  if (!groupIds.length) return map;
  const rows = await db
    .select({ groupId: schema.groupInstructors.groupId, name: schema.instructors.fullName })
    .from(schema.groupInstructors)
    .innerJoin(schema.instructors, eq(schema.instructors.id, schema.groupInstructors.instructorId))
    .where(and(inArray(schema.groupInstructors.groupId, groupIds), eq(schema.instructors.showOnSite, true)));
  for (const r of rows) map.set(r.groupId, [...(map.get(r.groupId) ?? []), r.name]);
  return map;
}

async function toPublic(rows: Row[]): Promise<(Row & { pg: PublicGroup })[]> {
  const ids = rows.map((r) => r.g.id);
  const [counts, instr] = await Promise.all([countsFor(ids), instructorsFor(ids)]);
  const now = new Date();
  return rows.map((r) => {
    const cnt = counts.get(r.g.id)!;
    const age = effectiveAge(r.g, r.c);
    return {
      ...r,
      pg: {
        id: r.g.id,
        label: r.g.label,
        days: r.g.days ?? [],
        daysNote: r.g.daysNote,
        start: r.g.startTime,
        end: r.g.endTime,
        ageMin: age.min,
        ageMax: age.max,
        gender: effectiveGender(r.g, r.c),
        capacity: r.g.capacity,
        seatsLeft: Math.max(0, (r.g.capacity ?? 0) - cnt.seats),
        waitlist: cnt.waitlist,
        waitlistLimit: r.g.waitlistLimit,
        lottery: r.g.placementMethod === "lottery" && !r.g.lotteryDrawnAt,
        state: groupState(r.g, r.c, r.t, cnt, now),
        center: r.ce ? { id: r.ce.id, code: r.ce.code, name: r.ce.name } : null,
        instructors: instr.get(r.g.id) ?? [],
        termName: r.t.name,
        applyOpensAt: r.t.applyOpensAt,
        applyClosesAt: r.t.applyClosesAt,
        classesStart: r.t.classesStart,
        classesEnd: r.t.classesEnd,
      },
    };
  });
}

export type CatalogFilters = {
  q?: string;
  age?: number;
  directorate?: string[];
  center?: string;
  category?: string;
  gender?: "K" | "E";
  dayparts?: DayPart[];
  openOnly?: boolean;
};

const norm = (s: string | null | undefined) => (s ?? "").toLocaleLowerCase("tr");

function groupMatches(r: Row & { pg: PublicGroup }, f: CatalogFilters) {
  const g = r.pg;
  if (f.age != null && Number.isFinite(f.age)) {
    const a = f.age;
    if ((g.ageMin != null && a < g.ageMin) || (g.ageMax != null && a > g.ageMax)) return false;
  }
  if (f.gender && g.gender !== "mixed" && g.gender !== f.gender) return false;
  if (f.center && r.ce?.code !== f.center) return false;
  if (f.dayparts?.length) {
    const parts = dayParts({ days: g.days, start: g.start, end: g.end });
    if (!f.dayparts.some((p) => parts.includes(p))) return false;
  }
  if (f.openOnly && g.state !== "open" && g.state !== "waitlist") return false;
  return true;
}

export async function listCourseCards(locale: Locale, f: CatalogFilters = {}): Promise<CourseCard[]> {
  const rows = await toPublic(await loadRows());
  const q = norm(f.q?.trim());
  const cards = new Map<string, CourseCard>();
  for (const r of rows) {
    if (f.category && r.cat.slug !== f.category) continue;
    if (f.directorate?.length && !f.directorate.includes(r.d.code)) continue;
    if (q && ![r.c.nameTr, r.c.nameKmr, r.c.nameZza, r.cat.nameTr, r.cat.nameKmr, r.cat.nameZza].some((n) => norm(n).includes(q)))
      continue;
    if (!groupMatches(r, f)) continue;
    const key = `${r.c.id}-${r.ce?.code ?? "x"}`;
    let card = cards.get(key);
    if (!card) {
      card = {
        key,
        courseId: r.c.id,
        name: pick(r.c, "name", locale),
        category: { slug: r.cat.slug, name: pick(r.cat, "name", locale), icon: r.cat.icon, color: r.cat.color },
        directorate: { code: r.d.code, short: pick(r.d, "short", locale), name: pick(r.d, "name", locale), color: r.d.color },
        theme: { color: r.c.color ?? r.cat.color, icon: r.c.icon ?? r.cat.icon },
        center: r.ce ? { code: r.ce.code, name: r.ce.name } : null,
        groups: [],
        state: "soon",
        ageMin: r.pg.ageMin,
        ageMax: r.pg.ageMax,
        gender: r.pg.gender,
      };
      cards.set(key, card);
    }
    card.groups.push(r.pg);
  }
  const out = [...cards.values()];
  for (const c of out) {
    c.state = bestState(c.groups.map((g) => g.state));
    const mins = c.groups.map((g) => g.ageMin);
    const maxs = c.groups.map((g) => g.ageMax);
    c.ageMin = mins.some((m) => m == null) ? null : Math.min(...(mins as number[]));
    c.ageMax = maxs.some((m) => m == null) ? null : Math.max(...(maxs as number[]));
    const genders = new Set(c.groups.map((g) => g.gender));
    c.gender = genders.size === 1 ? [...genders][0] : "mixed";
  }
  out.sort((a, b) => STATE_RANK[a.state] - STATE_RANK[b.state]);
  return out;
}

export async function getCourseDetail(courseId: number, locale: Locale) {
  const course = await db.query.courses.findFirst({ where: eq(schema.courses.id, courseId) });
  if (!course || !course.published) return null;
  const rows = await toPublic(await loadRows(and(eq(schema.courses.id, courseId))));
  const cat = (await db.query.categories.findFirst({ where: eq(schema.categories.id, course.categoryId) }))!;
  const dir = (await db.query.directorates.findFirst({ where: eq(schema.directorates.id, course.directorateId) }))!;
  const centerIds = [...new Set(rows.map((r) => r.ce?.id).filter(Boolean))] as number[];
  const centers = centerIds.length
    ? await db.select().from(schema.centers).where(inArray(schema.centers.id, centerIds))
    : [];
  // Rules can differ by centre, so the course page lists what any of its groups requires.
  const rules = await loadRules();
  const reqs = (rows.length ? rows.map((r) => r.g) : [{ centerId: null }]).map((g) => resolveFor(rules, g, course));
  const docText = reqs.map((r) => localText(r.documents.text, locale)).find(Boolean) ?? null;
  return {
    id: course.id,
    name: pick(course, "name", locale),
    description: pick(course, "desc", locale),
    requirements: pick(course, "requirements", locale),
    certificateType: course.certificateType,
    needs: {
      health: reqs.some((r) => r.health.level === "required"),
      contact: reqs.some((r) => r.contact.level === "required"),
      documents: reqs.some((r) => r.documents.level === "required") ? { text: docText } : null,
    },
    educationReq: course.educationReq,
    category: { slug: cat.slug, name: pick(cat, "name", locale), icon: cat.icon, color: cat.color },
    directorate: { code: dir.code, name: pick(dir, "name", locale), short: pick(dir, "short", locale), phone: dir.phone, color: dir.color },
    theme: { color: course.color ?? cat.color, icon: course.icon ?? cat.icon },
    groups: rows.map((r) => r.pg),
    centers,
    state: bestState(rows.map((r) => r.pg.state)),
  };
}

/** Everything the apply wizard needs about one group. */
export async function getGroupForApply(groupId: number, locale: Locale) {
  const rows = await toPublic(await loadRows(and(eq(schema.groups.id, groupId))));
  const r = rows[0];
  if (!r) return null;
  return {
    group: r.pg,
    course: {
      id: r.c.id,
      name: pick(r.c, "name", locale),
      educationReq: r.c.educationReq,
    },
    requirements: toPublicRequirements(resolveFor(await loadRules(), r.g, r.c), locale),
    center: r.ce,
    category: { name: pick(r.cat, "name", locale), icon: r.cat.icon, color: r.cat.color },
    directorate: { short: pick(r.d, "short", locale) },
    theme: { color: r.c.color ?? r.cat.color, icon: r.c.icon ?? r.cat.icon },
  };
}

export async function getGroupsByIds(ids: number[], locale: Locale) {
  if (!ids.length) return [];
  const rows = await toPublic(await loadRows(and(inArray(schema.groups.id, ids))));
  return rows.map((r) => ({ ...r.pg, courseName: pick(r.c, "name", locale), courseId: r.c.id }));
}

export async function getCounters() {
  const [courses] = await db
    .select({ n: sql<number>`count(distinct ${schema.courses.id})` })
    .from(schema.courses)
    .innerJoin(schema.groups, eq(schema.groups.courseId, schema.courses.id))
    .innerJoin(schema.terms, eq(schema.terms.id, schema.groups.termId))
    .where(and(eq(schema.courses.published, true), eq(schema.terms.active, true)));
  const [centers] = await db
    .select({ n: sql<number>`count(*)` })
    .from(schema.centers)
    .where(eq(schema.centers.active, true));
  const [trainees] = await db.select({ n: sql<number>`count(*)` }).from(schema.enrollments);
  return { courses: Number(courses.n), centers: Number(centers.n), trainees: Number(trainees.n) };
}

export async function listCategories(locale: Locale) {
  const rows = await db.select().from(schema.categories).orderBy(asc(schema.categories.sortOrder));
  return rows.map((c) => ({ slug: c.slug, name: pick(c, "name", locale), icon: c.icon, color: c.color }));
}

export async function listDirectorates(locale: Locale) {
  const rows = await db
    .select()
    .from(schema.directorates)
    .where(eq(schema.directorates.active, true))
    .orderBy(asc(schema.directorates.sortOrder));
  return rows.map((d) => ({
    id: d.id,
    code: d.code,
    name: pick(d, "name", locale),
    short: pick(d, "short", locale),
    about: pick(d, "about", locale),
    color: d.color,
    phone: d.phone,
    services: (d.services ?? []).map((s) => ({
      icon: s.icon,
      title: (locale === "kmr" ? s.titleKmr : locale === "zza" ? s.titleZza : null) || s.titleTr,
      text: (locale === "kmr" ? s.textKmr : locale === "zza" ? s.textZza : null) || s.textTr || "",
    })),
  }));
}

export async function listCenters() {
  const centers = await db.select().from(schema.centers).where(eq(schema.centers.active, true)).orderBy(asc(schema.centers.name));
  const rows = await toPublic(await loadRows());
  const openCourses = new Map<number, Set<number>>();
  for (const r of rows) {
    if (!r.ce || (r.pg.state !== "open" && r.pg.state !== "waitlist")) continue;
    openCourses.set(r.ce.id, (openCourses.get(r.ce.id) ?? new Set()).add(r.c.id));
  }
  const dirs = await db.select().from(schema.directorates);
  return centers.map((c) => {
    const directorate = dirs.find((d) => d.id === c.directorateId) ?? null;
    return {
      ...c,
      openCourses: openCourses.get(c.id)?.size ?? 0,
      directorate,
      theme: { color: c.color ?? directorate?.color ?? "#2f6b3a", icon: c.icon ?? "library" },
    };
  });
}

export async function listAnnouncements(locale: Locale, limit?: number) {
  const q = db
    .select()
    .from(schema.announcements)
    .where(eq(schema.announcements.published, true))
    .orderBy(desc(schema.announcements.date));
  const rows = limit ? await q.limit(limit) : await q;
  return rows.map((a) => ({
    id: a.id,
    kind: a.kind,
    title: pick(a, "title", locale),
    body: pick(a, "body", locale),
    date: a.date,
    location: a.location,
  }));
}
