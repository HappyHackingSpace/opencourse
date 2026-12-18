"use server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { AttendanceStatus } from "@/db/schema";
import { audit, requireStaff } from "@/server/auth";
import { sendTemplated } from "@/server/sms";
import { scopedGroup } from "@/server/panel/admin-scope";
import { absenceCounts, traineesOf } from "@/server/panel/attendance";
import { fail, ok, type ActionResult } from "@/server/panel/result";

const STATUSES: AttendanceStatus[] = ["present", "absent", "excused"];

export async function saveAttendance(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await requireStaff(["admin", "manager", "staff", "instructor"]);
  const groupId = Number(fd.get("groupId"));
  const date = String(fd.get("date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail("Ders tarihi geçersiz.");
  const g = await scopedGroup(user, groupId);
  if (!g) return fail("Bu grup için yetkiniz yok.");

  const trainees = await traineesOf(groupId);
  const marks = trainees.map((t) => {
    const s = String(fd.get(`p_${t.personId}`) ?? "present") as AttendanceStatus;
    return { personId: t.personId, status: STATUSES.includes(s) ? s : "present" };
  });
  for (const m of marks) {
    await db
      .insert(schema.attendance)
      .values({ groupId, lessonDate: date, personId: m.personId, status: m.status, takenBy: user.id })
      .onConflictDoUpdate({
        target: [schema.attendance.groupId, schema.attendance.lessonDate, schema.attendance.personId],
        set: { status: m.status, takenBy: user.id },
      });
  }
  await audit(user.id, "attendance.save", "group", groupId, undefined, { date, marks });

  // Warn the trainee (or guardian) once, one lesson before the absence limit is reached.
  const counts = await absenceCounts(groupId);
  let warned = 0;
  for (const t of trainees) {
    const n = counts.get(t.personId) ?? 0;
    if (n >= Math.max(1, g.absenceLimit - 1) && !t.absenceWarnedAt && t.enrollmentStatus === "active") {
      await sendTemplated(
        "absence_warning",
        { ad: t.firstName, kurs: g.courseName, n, sinir: g.absenceLimit },
        { phone: t.contactPhone, personId: t.personId, applicationId: t.applicationId, directorateId: g.directorateId },
      );
      await db.update(schema.enrollments).set({ absenceWarnedAt: new Date() }).where(eq(schema.enrollments.id, t.enrollmentId));
      warned++;
    }
  }
  revalidatePath("/dashboard/attendance");
  const absent = marks.filter((m) => m.status === "absent").length;
  return ok(
    `Yoklama kaydedildi: ${marks.length - absent} var, ${absent} yok.` +
      (warned ? ` ${warned} kişiye devamsızlık uyarısı gönderildi.` : ""),
  );
}

export async function removeEnrollment(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await requireStaff(["admin", "manager"]);
  const enrollmentId = Number(fd.get("enrollmentId"));
  const reason = String(fd.get("reason") ?? "").trim();
  if (!reason) return fail("Çıkarma gerekçesi yazın.");
  const row = await db
    .select({ e: schema.enrollments, groupId: schema.applications.groupId })
    .from(schema.enrollments)
    .innerJoin(schema.applications, eq(schema.applications.id, schema.enrollments.applicationId))
    .where(eq(schema.enrollments.id, enrollmentId))
    .get();
  if (!row) return fail("Kayıt bulunamadı.");
  if (!(await scopedGroup(user, row.groupId))) return fail("Bu kayıt sizin müdürlüğünüze ait değil.");
  await db
    .update(schema.enrollments)
    .set({ status: "removed", exitReason: `Devamsızlık: ${reason}` })
    .where(and(eq(schema.enrollments.id, enrollmentId), eq(schema.enrollments.status, "active")));
  await audit(user.id, "enrollment.remove", "enrollment", enrollmentId, { status: row.e.status }, { status: "removed", reason });
  revalidatePath(`/dashboard/attendance/${row.groupId}`);
  return ok("Kursiyer kurstan çıkarıldı.");
}
