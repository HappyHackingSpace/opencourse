import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { assertScope, scopeOf, type StaffUser } from "@/server/auth";
import { countsFor, groupState, type Counts, type GroupState } from "@/server/enrollment";
import { formatDays, formatTimeRange } from "@/domain/format";

export type Group = typeof schema.groups.$inferSelect;
export type Course = typeof schema.courses.$inferSelect;
export type Term = typeof schema.terms.$inferSelect;
export type Center = typeof schema.centers.$inferSelect;

export async function listTerms() {
  return db.select().from(schema.terms).orderBy(desc(schema.terms.applyOpensAt));
}

/** The active term whose application window is open now, else the most recent active one. */
export async function defaultTerm(terms?: Term[]) {
  const all = terms ?? (await listTerms());
  const now = new Date();
  return (
    all.find((t) => t.active && t.applyOpensAt <= now && now <= t.applyClosesAt) ??
    all.find((t) => t.active) ??
    all[0] ??
    null
  );
}

export async function pickTerm(param: string | undefined) {
  const terms = await listTerms();
  const id = Number(param);
  const term = (id && terms.find((t) => t.id === id)) || (await defaultTerm(terms));
  return { terms, term };
}

export type GroupRow = {
  g: Group;
  c: Course;
  t: Term;
  center: Center | null;
  directorate: typeof schema.directorates.$inferSelect;
  counts: Counts;
  state: GroupState;
  label: string;
};

export function groupLabel(c: Course, g: Group, center: Center | null) {
  return [c.nameTr, center?.name.replace(/ (Kadın Yaşam Merkezi|Kadın Merkezi|Kültür Merkezi|Halk Kütüphanesi|Kütüphanesi)$/, ""), g.label]
    .filter(Boolean)
    .join(" · ");
}

export function scheduleText(g: Group) {
  const d = formatDays(g.days, "tr");
  const t = formatTimeRange(g.startTime, g.endTime);
  return [d || g.daysNote, t].filter(Boolean).join(" ") || "Gün ve saat belirsiz";
}

/** Groups visible to the user, optionally limited to a term. Directorate scope is applied here. */
export async function scopedGroups(user: StaffUser, termId?: number | null): Promise<GroupRow[]> {
  const scope = scopeOf(user);
  const conds = [];
  if (scope !== null) conds.push(eq(schema.courses.directorateId, scope));
  if (termId) conds.push(eq(schema.groups.termId, termId));
  const rows = await db
    .select({
      g: schema.groups,
      c: schema.courses,
      t: schema.terms,
      center: schema.centers,
      directorate: schema.directorates,
    })
    .from(schema.groups)
    .innerJoin(schema.courses, eq(schema.courses.id, schema.groups.courseId))
    .innerJoin(schema.terms, eq(schema.terms.id, schema.groups.termId))
    .innerJoin(schema.directorates, eq(schema.directorates.id, schema.courses.directorateId))
    .leftJoin(schema.centers, eq(schema.centers.id, schema.groups.centerId))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(asc(schema.courses.nameTr), asc(schema.groups.id));
  const counts = await countsFor(rows.map((r) => r.g.id));
  return rows.map((r) => {
    const cnt = counts.get(r.g.id)!;
    return { ...r, counts: cnt, state: groupState(r.g, r.c, r.t, cnt), label: groupLabel(r.c, r.g, r.center) };
  });
}

export async function loadGroupInScope(user: StaffUser, groupId: number) {
  const g = await db.query.groups.findFirst({ where: eq(schema.groups.id, groupId) });
  if (!g) throw new Error("Grup bulunamadı");
  const c = (await db.query.courses.findFirst({ where: eq(schema.courses.id, g.courseId) }))!;
  assertScope(user, c.directorateId);
  return { g, c };
}

export async function loadCourseInScope(user: StaffUser, courseId: number) {
  const c = await db.query.courses.findFirst({ where: eq(schema.courses.id, courseId) });
  if (!c) throw new Error("Kurs bulunamadı");
  assertScope(user, c.directorateId);
  return c;
}

/** Throws unless every application belongs to the user's directorate. */
export async function assertAppsInScope(user: StaffUser, ids: number[]) {
  if (!ids.length) return [];
  const rows = await db
    .select({ id: schema.applications.id, dir: schema.courses.directorateId, groupId: schema.applications.groupId })
    .from(schema.applications)
    .innerJoin(schema.groups, eq(schema.groups.id, schema.applications.groupId))
    .innerJoin(schema.courses, eq(schema.courses.id, schema.groups.courseId))
    .where(inArray(schema.applications.id, ids));
  if (rows.length !== ids.length) throw new Error("Başvuru bulunamadı");
  for (const r of rows) assertScope(user, r.dir);
  return rows;
}

/** Person is visible when they have an application in the user's directorate (admin and executive see all). */
export async function personInScope(user: StaffUser, personId: number): Promise<boolean> {
  const scope = scopeOf(user);
  if (scope === null) return true;
  const hit = await db
    .select({ id: schema.applications.id })
    .from(schema.applications)
    .innerJoin(schema.groups, eq(schema.groups.id, schema.applications.groupId))
    .innerJoin(schema.courses, eq(schema.courses.id, schema.groups.courseId))
    .where(and(eq(schema.applications.personId, personId), eq(schema.courses.directorateId, scope)))
    .limit(1);
  if (hit.length) return true;
  // Guardians are visible through their children.
  const kids = await db
    .select({ id: schema.guardianships.childId })
    .from(schema.guardianships)
    .where(eq(schema.guardianships.guardianId, personId));
  for (const k of kids) if (await personInScope(user, k.id)) return true;
  return false;
}

export async function scopedDirectorates(user: StaffUser) {
  const scope = scopeOf(user);
  return db
    .select()
    .from(schema.directorates)
    .where(scope === null ? undefined : eq(schema.directorates.id, scope))
    .orderBy(asc(schema.directorates.sortOrder));
}

export const RULE_ERROR_TR: Record<string, string> = {
  not_available: "Grup henüz başvuruya açık değil (merkez, gün-saat ya da kontenjan eksik).",
  window: "Dönemin başvuru tarihleri dışında.",
  age: "Yaş grubun yaş aralığına uymuyor (dönem başlangıcındaki yaş esas alınır).",
  gender: "Cinsiyet grubun şartına uymuyor.",
  education: "Öğrenim şartı onaylanmadı.",
  health: "Sağlık beyanı onaylanmadı.",
  duplicate_course: "Kişinin bu dönem aynı kursta başka başvurusu var.",
  conflict: "Kişinin saatleri çakışan başka bir başvurusu var.",
  term_limit: "Kişi bu dönemin kurs sınırına ulaşmış.",
  full: "Grupta yer yok ve yedek listesi dolu.",
  identity_mismatch: "Bu TC ile kayıtlı bilgiler uyuşmuyor.",
  guardian_required: "18 yaş altı için veli bilgileri zorunlu.",
  contact_required: "Acil durumda aranacak kişinin bilgileri zorunlu.",
  documents_required: "Bu kurs için belge yüklenmesi zorunlu.",
  id_not_seen: "Kimlik görülmeden masadan kayıt yapılamaz.",
  privacy_required: "Aydınlatma metni onayı zorunlu.",
  lottery_done: "Bu grubun kurası zaten çekildi.",
  lottery_not_ready: "Kura, başvuru süresi bitince çekilebilir.",
};
