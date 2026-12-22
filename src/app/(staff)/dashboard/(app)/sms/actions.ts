"use server";
import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { audit, requireStaff, scopeOf } from "@/server/auth";
import { dispatchScheduled, sendSms } from "@/server/sms";
import { countSms, renderTemplate } from "@/domain/sms-text";
import { getSettings } from "@/lib/site";
import { parseCriteria, resolveRecipients } from "@/server/panel/sms-batches";
import { fail, ok, type ActionResult } from "@/server/panel/result";

const OPS = ["admin", "manager", "staff"] as const;

const describe = (fd: FormData) => String(fd.get("targetDesc") ?? "").slice(0, 200) || "Seçilen alıcılar";

export async function previewRecipients(fd: FormData) {
  const user = await requireStaff([...OPS]);
  if (!(fd instanceof FormData)) return { count: 0, excludedNoConsent: 0, unmatchedPhones: [] as string[], sample: null };
  const r = await resolveRecipients(user, parseCriteria(fd));
  return {
    count: r.recipients.length,
    excludedNoConsent: r.excludedNoConsent,
    unmatchedPhones: r.unmatchedPhones,
    sample: r.recipients[0]?.vars ?? null,
  };
}

export async function sendTest(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await requireStaff([...OPS]);
  if (!user.phone) return fail("Hesabınızda telefon kayıtlı değil.");
  const body = String(fd.get("body") ?? "").trim();
  if (!body) return fail("Mesaj metni boş.");
  const r = await resolveRecipients(user, parseCriteria(fd));
  const text = renderTemplate(body, r.recipients[0]?.vars ?? {});
  await sendSms({ phone: user.phone, body: text, kind: "test", senderUserId: user.id, directorateId: user.directorateId });
  return ok(`Deneme mesajı ${user.phone.slice(-4)} ile biten telefonunuza gönderildi.`);
}

export async function createBatch(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await requireStaff([...OPS]);
  const body = String(fd.get("body") ?? "").trim();
  if (!body) return fail("Mesaj metni boş.");
  const criteria = parseCriteria(fd);
  const { recipients } = await resolveRecipients(user, criteria);
  if (!recipients.length) return fail("Alıcı bulunamadı.");

  const whenRaw = String(fd.get("scheduledAt") ?? "");
  // datetime-local has no zone; staff work in Turkey time (UTC+3, no DST).
  const scheduledAt = whenRaw ? new Date(`${whenRaw}:00+03:00`) : null;
  if (scheduledAt && Number.isNaN(scheduledAt.getTime())) return fail("Planlanan zaman geçersiz.");
  if (scheduledAt && scheduledAt < new Date()) return fail("Planlanan zaman geçmişte olamaz.");

  const { bulkSmsApprovalThreshold } = await getSettings();
  const needsApproval = recipients.length > bulkSmsApprovalThreshold && user.role === "staff";
  const status = needsApproval ? "awaiting_approval" : scheduledAt ? "scheduled" : "sent";

  const [batch] = await db
    .insert(schema.smsBatches)
    .values({
      directorateId: user.directorateId,
      createdBy: user.id,
      approvedBy: needsApproval ? null : user.id,
      templateKey: String(fd.get("templateKey") ?? "") || null,
      targetDesc: describe(fd),
      body,
      recipientCount: recipients.length,
      status,
      scheduledAt,
    })
    .returning();

  if (needsApproval) {
    // Held messages carry no schedule so the ticker leaves them alone until a manager approves.
    await db.insert(schema.smsMessages).values(
      recipients.map((r) => {
        const text = renderTemplate(body, r.vars);
        const c = countSms(text);
        return {
          batchId: batch.id, kind: "bulk" as const, templateKey: batch.templateKey, directorateId: user.directorateId,
          personId: r.personId, applicationId: r.applicationId, phone: r.phone, body: text, chars: c.chars,
          segments: c.segments, senderUserId: user.id, status: "queued" as const, scheduledAt: null,
        };
      }),
    );
  } else {
    for (const r of recipients)
      await sendSms({
        phone: r.phone, body: renderTemplate(body, r.vars), kind: "bulk", templateKey: batch.templateKey ?? undefined,
        personId: r.personId, applicationId: r.applicationId, directorateId: user.directorateId, senderUserId: user.id,
        batchId: batch.id, scheduledAt,
      });
  }
  await audit(user.id, "sms.batch.create", "sms_batch", batch.id, undefined, {
    target: batch.targetDesc, count: recipients.length, status, scheduledAt,
  });
  revalidatePath("/dashboard/sms");
  if (needsApproval)
    return ok(`${recipients.length} alıcılı gönderim ${bulkSmsApprovalThreshold} kişi sınırını aştığı için müdürlük yöneticisinin onayına gönderildi.`);
  return ok(scheduledAt ? `${recipients.length} SMS planlandı.` : `${recipients.length} SMS gönderildi.`);
}

async function batchForManager(batchId: number) {
  const user = await requireStaff(["admin", "manager"]);
  const batch = await db.query.smsBatches.findFirst({ where: eq(schema.smsBatches.id, batchId) });
  if (!batch) return { user, batch: null };
  const scope = scopeOf(user);
  if (scope !== null && batch.directorateId !== scope) return { user, batch: null };
  return { user, batch };
}

export async function approveBatch(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const { user, batch } = await batchForManager(Number(fd.get("batchId")));
  if (!batch || batch.status !== "awaiting_approval") return fail("Onay bekleyen gönderim bulunamadı.");
  const future = batch.scheduledAt && batch.scheduledAt > new Date();
  const when = future ? batch.scheduledAt! : new Date();
  await db.update(schema.smsBatches).set({ status: future ? "scheduled" : "sent", approvedBy: user.id }).where(eq(schema.smsBatches.id, batch.id));
  await db
    .update(schema.smsMessages)
    .set({ scheduledAt: when })
    .where(and(eq(schema.smsMessages.batchId, batch.id), eq(schema.smsMessages.status, "queued")));
  if (!future) await dispatchScheduled();
  await audit(user.id, "sms.batch.approve", "sms_batch", batch.id, { status: batch.status }, { status: future ? "scheduled" : "sent" });
  revalidatePath("/dashboard/sms");
  return ok(future ? "Gönderim onaylandı ve planlandı." : `Gönderim onaylandı, ${batch.recipientCount} SMS gönderildi.`);
}

export async function rejectBatch(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const { user, batch } = await batchForManager(Number(fd.get("batchId")));
  if (!batch || !["awaiting_approval", "scheduled"].includes(batch.status)) return fail("İptal edilebilecek gönderim bulunamadı.");
  await db.update(schema.smsBatches).set({ status: "rejected", approvedBy: user.id }).where(eq(schema.smsBatches.id, batch.id));
  await db
    .update(schema.smsMessages)
    .set({ status: "cancelled" })
    .where(and(eq(schema.smsMessages.batchId, batch.id), inArray(schema.smsMessages.status, ["queued"])));
  await audit(user.id, "sms.batch.reject", "sms_batch", batch.id, { status: batch.status }, { status: "rejected" });
  revalidatePath("/dashboard/sms");
  return ok("Gönderim iptal edildi; mesajlar gönderilmeyecek.");
}
