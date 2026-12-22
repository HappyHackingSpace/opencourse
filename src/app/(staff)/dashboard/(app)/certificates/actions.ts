"use server";
import { revalidatePath } from "next/cache";
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { audit, requireStaff } from "@/server/auth";
import { sendTemplated } from "@/server/sms";
import { scopedGroup } from "@/server/panel/admin-scope";
import { enrollmentsForGroup, newVerifyCode, nextCertNumber, verifyUrl } from "@/server/panel/certificates";
import { fail, ok, type ActionResult } from "@/server/panel/result";

const OPS = ["admin", "manager", "staff"] as const;

export async function markCompleted(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await requireStaff([...OPS]);
  const groupId = Number(fd.get("groupId"));
  if (!(await scopedGroup(user, groupId))) return fail("Bu grup için yetkiniz yok.");
  const ids = fd.getAll("enrollmentId").map(Number).filter(Boolean);
  const valid = (await enrollmentsForGroup(groupId)).filter((e) => e.status === "active" && ids.includes(e.enrollmentId));
  if (!valid.length) return fail("Tamamlandı işaretlenecek aktif kursiyer seçin.");
  await db
    .update(schema.enrollments)
    .set({ status: "completed" })
    .where(inArray(schema.enrollments.id, valid.map((v) => v.enrollmentId)));
  await audit(user.id, "enrollment.complete", "group", groupId, undefined, { enrollments: valid.map((v) => v.enrollmentId) });
  revalidatePath("/dashboard/certificates");
  return ok(`${valid.length} kursiyer tamamladı olarak işaretlendi.`);
}

export async function issueCertificates(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await requireStaff([...OPS]);
  const groupId = Number(fd.get("groupId"));
  const g = await scopedGroup(user, groupId);
  if (!g) return fail("Bu grup için yetkiniz yok.");
  const notify = fd.get("notify") === "on";
  const course = await db.query.courses.findFirst({ where: eq(schema.courses.id, g.courseId) });
  const pending = (await enrollmentsForGroup(groupId)).filter((e) => e.status === "completed" && !e.certId);
  if (!pending.length) return fail("Belgesi üretilmemiş, kursu tamamlamış kursiyer yok.");
  const num = await nextCertNumber(new Date().getFullYear());
  const now = new Date();
  const issued: { id: number; code: string; e: (typeof pending)[number] }[] = [];
  for (const [i, e] of pending.entries()) {
    const code = newVerifyCode();
    const [c] = await db
      .insert(schema.certificates)
      .values({
        enrollmentId: e.enrollmentId,
        personId: e.personId,
        courseId: g.courseId,
        type: course?.certificateType ?? "Katılım belgesi",
        number: num(i),
        verifyCode: code,
        issuedBy: user.id,
        issuedAt: now,
      })
      .onConflictDoNothing()
      .returning();
    if (c) issued.push({ id: c.id, code, e });
  }
  if (notify)
    for (const x of issued)
      await sendTemplated(
        "course_end",
        // No survey tool yet; the contact page collects feedback so the template never ships an empty placeholder.
        { kurs: g.courseName, belge_link: verifyUrl(x.code), anket_link: `${process.env.PUBLIC_BASE_URL ?? "http://localhost:3217"}/tr/info/contact` },
        { phone: x.e.contactPhone, personId: x.e.personId, applicationId: x.e.applicationId, directorateId: g.directorateId, senderUserId: user.id },
      );
  await audit(user.id, "certificate.issue", "group", groupId, undefined, { certificates: issued.map((x) => x.id), notify });
  revalidatePath("/dashboard/certificates");
  return ok(`${issued.length} belge üretildi${notify ? " ve SMS ile bildirildi" : ""}.`);
}

export async function revokeCertificate(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await requireStaff(["admin", "manager"]);
  const id = Number(fd.get("certId"));
  const row = await db
    .select({ c: schema.certificates, groupId: schema.applications.groupId })
    .from(schema.certificates)
    .innerJoin(schema.enrollments, eq(schema.enrollments.id, schema.certificates.enrollmentId))
    .innerJoin(schema.applications, eq(schema.applications.id, schema.enrollments.applicationId))
    .where(eq(schema.certificates.id, id))
    .get();
  if (!row || !(await scopedGroup(user, row.groupId))) return fail("Belge bulunamadı.");
  await db.delete(schema.certificates).where(eq(schema.certificates.id, id));
  await audit(user.id, "certificate.revoke", "certificate", id, row.c, undefined);
  revalidatePath("/dashboard/certificates");
  return ok("Belge iptal edildi; doğrulama kodu artık geçersiz.");
}
