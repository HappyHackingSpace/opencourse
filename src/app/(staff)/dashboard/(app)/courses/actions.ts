"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import type { GenderRule, PlacementMethod } from "@/db/schema";
import { assertScope, audit, requireStaff, scopeOf } from "@/server/auth";
import { loadCourseInScope, loadGroupInScope } from "@/server/panel/scope";
import { OPS_ROLES } from "@/components/panel/nav";

export type FormState = { error?: string; ok?: string };

const str = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v === "" ? null : v;
};
const int = (f: FormData, k: string) => {
  const v = str(f, k);
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : null;
};
const bool = (f: FormData, k: string) => f.get(k) === "on" || f.get(k) === "true";
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function saveCourse(_: FormState, f: FormData): Promise<FormState> {
  const user = await requireStaff(OPS_ROLES);
  const id = int(f, "id");
  const nameTr = str(f, "nameTr");
  const categoryId = int(f, "categoryId");
  if (!nameTr) return { error: "Kurs adı (TR) zorunlu." };
  if (!categoryId) return { error: "Kategori seçin." };
  const ageMin = int(f, "ageMin");
  const ageMax = int(f, "ageMax");
  if (ageMin != null && ageMax != null && ageMin > ageMax) return { error: "En küçük yaş en büyük yaştan büyük olamaz." };

  // Non-admins always write to their own directorate, whatever the form says.
  const scope = scopeOf(user);
  const directorateId = scope ?? int(f, "directorateId");
  if (!directorateId) return { error: "Müdürlük seçin." };

  const values = {
    directorateId,
    categoryId,
    nameTr,
    nameKmr: str(f, "nameKmr"),
    nameZza: str(f, "nameZza"),
    descTr: str(f, "descTr"),
    descKmr: str(f, "descKmr"),
    descZza: str(f, "descZza"),
    requirementsTr: str(f, "requirementsTr"),
    requirementsKmr: str(f, "requirementsKmr"),
    requirementsZza: str(f, "requirementsZza"),
    certificateType: str(f, "certificateType"),
    ageMin,
    ageMax,
    gender: (str(f, "gender") ?? "mixed") as GenderRule,
    educationReq: str(f, "educationReq"),
    absenceLimit: int(f, "absenceLimit") ?? 4,
    published: bool(f, "published"),
    note: str(f, "note"),
  };

  let courseId = id;
  if (id) {
    const old = await loadCourseInScope(user, id);
    await db.update(schema.courses).set(values).where(eq(schema.courses.id, id));
    await audit(user.id, "course_update", "course", id, old, values);
  } else {
    const [row] = await db.insert(schema.courses).values(values).returning();
    courseId = row.id;
    await audit(user.id, "course_create", "course", row.id, undefined, values);
  }
  revalidatePath("/dashboard/courses");
  if (!id) redirect(`/dashboard/courses/${courseId}`);
  return { ok: "Kurs kaydedildi." };
}

export async function saveGroup(_: FormState, f: FormData): Promise<FormState> {
  const user = await requireStaff(OPS_ROLES);
  const id = int(f, "id");
  const courseId = int(f, "courseId");
  const termId = int(f, "termId");
  if (!courseId || !termId) return { error: "Kurs ve dönem zorunlu." };
  const course = await loadCourseInScope(user, courseId);

  const days = f.getAll("days").map(Number).filter((d) => d >= 1 && d <= 7);
  const startTime = str(f, "startTime");
  const endTime = str(f, "endTime");
  if ((startTime && !TIME.test(startTime)) || (endTime && !TIME.test(endTime))) return { error: "Saatleri SS:DD biçiminde girin." };
  if (startTime && endTime && startTime >= endTime) return { error: "Bitiş saati başlangıçtan sonra olmalı." };
  const capacity = int(f, "capacity");
  if (capacity != null && capacity < 1) return { error: "Kontenjan en az 1 olmalı." };

  const centerId = int(f, "centerId");
  if (centerId) {
    const center = await db.query.centers.findFirst({ where: eq(schema.centers.id, centerId) });
    if (!center) return { error: "Merkez bulunamadı." };
  }

  const values = {
    courseId,
    termId,
    centerId,
    label: str(f, "label"),
    days,
    daysNote: str(f, "daysNote"),
    startTime,
    endTime,
    ageMin: int(f, "ageMin"),
    ageMax: int(f, "ageMax"),
    gender: (str(f, "gender") as GenderRule | null) ?? null,
    capacity,
    waitlistLimit: int(f, "waitlistLimit") ?? 10,
    placementMethod: (str(f, "placementMethod") ?? "queue") as PlacementMethod,
    confirmHours: int(f, "confirmHours") ?? 48,
    published: bool(f, "published"),
    note: str(f, "note"),
  };

  let groupId = id;
  if (id) {
    const { g } = await loadGroupInScope(user, id);
    if (g.lotteryDrawnAt && values.placementMethod !== g.placementMethod)
      return { error: "Kurası çekilmiş grubun yerleştirme yöntemi değiştirilemez." };
    await db.update(schema.groups).set(values).where(eq(schema.groups.id, id));
    await audit(user.id, "group_update", "group", id, g, values);
  } else {
    const [row] = await db.insert(schema.groups).values(values).returning();
    groupId = row.id;
    await audit(user.id, "group_create", "group", row.id, undefined, values);
  }

  // Instructors must belong to the course's directorate.
  const instructorIds = f.getAll("instructors").map(Number).filter(Boolean);
  const valid = instructorIds.length
    ? await db
        .select({ id: schema.instructors.id })
        .from(schema.instructors)
        .where(and(inArray(schema.instructors.id, instructorIds), eq(schema.instructors.directorateId, course.directorateId)))
    : [];
  await db.delete(schema.groupInstructors).where(eq(schema.groupInstructors.groupId, groupId!));
  if (valid.length)
    await db.insert(schema.groupInstructors).values(valid.map((v) => ({ groupId: groupId!, instructorId: v.id })));

  revalidatePath("/dashboard/courses");
  redirect(`/dashboard/courses/${courseId}?term=${termId}`);
}

export async function deleteGroup(groupId: number): Promise<FormState> {
  const user = await requireStaff(OPS_ROLES);
  const { g } = await loadGroupInScope(user, groupId);
  const apps = await db.query.applications.findFirst({ where: eq(schema.applications.groupId, groupId) });
  if (apps) return { error: "Başvurusu olan grup silinemez; yayından kaldırın." };
  await db.delete(schema.groupInstructors).where(eq(schema.groupInstructors.groupId, groupId));
  await db.delete(schema.groups).where(eq(schema.groups.id, groupId));
  await audit(user.id, "group_delete", "group", groupId, g);
  revalidatePath("/dashboard/courses");
  return { ok: "Grup silindi." };
}

export async function saveTerm(_: FormState, f: FormData): Promise<FormState> {
  // Terms are shared by every directorate, so only Bilgi İşlem may create or change them.
  const user = await requireStaff(["admin"]);
  const id = int(f, "id");
  const name = str(f, "name");
  const opens = str(f, "applyOpensAt");
  const closes = str(f, "applyClosesAt");
  const classesStart = str(f, "classesStart");
  const classesEnd = str(f, "classesEnd");
  if (!name || !opens || !closes || !classesStart || !classesEnd) return { error: "Tüm tarih alanları zorunlu." };
  const applyOpensAt = new Date(`${opens}:00+03:00`);
  const applyClosesAt = new Date(`${closes}:00+03:00`);
  if (isNaN(+applyOpensAt) || isNaN(+applyClosesAt)) return { error: "Tarihler geçersiz." };
  if (applyOpensAt >= applyClosesAt) return { error: "Başvuru kapanışı açılıştan sonra olmalı." };
  if (classesStart > classesEnd) return { error: "Ders bitişi başlangıçtan sonra olmalı." };
  const values = {
    name,
    applyOpensAt,
    applyClosesAt,
    classesStart,
    classesEnd,
    maxCoursesPerPerson: int(f, "maxCoursesPerPerson") ?? 2,
    active: bool(f, "active"),
  };
  if (id) {
    const old = await db.query.terms.findFirst({ where: eq(schema.terms.id, id) });
    await db.update(schema.terms).set(values).where(eq(schema.terms.id, id));
    await audit(user.id, "term_update", "term", id, old, values);
  } else {
    const [row] = await db.insert(schema.terms).values(values).returning();
    await audit(user.id, "term_create", "term", row.id, undefined, values);
  }
  revalidatePath("/dashboard/courses");
  redirect("/dashboard/courses/terms");
}

/** Copies the user's groups from one term to another; applications are never copied. */
export async function copyTerm(_: FormState, f: FormData): Promise<FormState> {
  const user = await requireStaff(["admin", "manager"]);
  const from = int(f, "from");
  const to = int(f, "to");
  if (!from || !to || from === to) return { error: "Farklı iki dönem seçin." };
  const scope = scopeOf(user);
  const rows = await db
    .select({ g: schema.groups, dir: schema.courses.directorateId })
    .from(schema.groups)
    .innerJoin(schema.courses, eq(schema.courses.id, schema.groups.courseId))
    .where(and(eq(schema.groups.termId, from), scope === null ? undefined : eq(schema.courses.directorateId, scope)));
  const existing = await db.select({ courseId: schema.groups.courseId, label: schema.groups.label, centerId: schema.groups.centerId })
    .from(schema.groups)
    .where(eq(schema.groups.termId, to));
  const key = (x: { courseId: number; label: string | null; centerId: number | null }) => `${x.courseId}|${x.label}|${x.centerId}`;
  const have = new Set(existing.map(key));
  let n = 0;
  for (const { g, dir } of rows) {
    assertScope(user, dir);
    if (have.has(key(g))) continue;
    const { id: oldId, lotteryDrawnAt: _a, lotteryDrawnBy: _b, lotterySeed: _c, ...rest } = g;
    void _a; void _b; void _c;
    const [row] = await db.insert(schema.groups).values({ ...rest, termId: to, published: false }).returning();
    const ins = await db.select().from(schema.groupInstructors).where(eq(schema.groupInstructors.groupId, oldId));
    if (ins.length) await db.insert(schema.groupInstructors).values(ins.map((i) => ({ groupId: row.id, instructorId: i.instructorId })));
    n++;
  }
  await audit(user.id, "term_copy", "term", to, { from }, { copied: n });
  revalidatePath("/dashboard/courses");
  return { ok: n ? `${n} grup kopyalandı. Gruplar yayında değil; kontrol edip yayına alın.` : "Kopyalanacak yeni grup yok." };
}
