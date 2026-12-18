"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { audit, requireStaff, scopeOf } from "@/server/auth";
import { fail, ok, type ActionResult } from "@/server/panel/result";

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim() || null;

export async function saveAnnouncement(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await requireStaff(["admin", "manager", "staff"]);
  const id = Number(fd.get("id")) || null;
  const scope = scopeOf(user);
  const titleTr = s(fd, "titleTr");
  const bodyTr = s(fd, "bodyTr");
  const date = s(fd, "date");
  if (!titleTr || !bodyTr || !date) return fail("Türkçe başlık, metin ve tarih zorunlu.");
  const kind = fd.get("kind") === "event" ? "event" : "announcement";
  // Directorate staff can only publish under their own directorate.
  const directorateId = scope !== null ? scope : Number(fd.get("directorateId")) || null;
  const values = {
    kind: kind as "event" | "announcement",
    titleTr,
    titleKmr: s(fd, "titleKmr"),
    titleZza: s(fd, "titleZza"),
    bodyTr,
    bodyKmr: s(fd, "bodyKmr"),
    bodyZza: s(fd, "bodyZza"),
    date,
    location: s(fd, "location"),
    published: fd.get("published") === "on",
    directorateId,
  };
  if (id) {
    const old = await db.query.announcements.findFirst({ where: eq(schema.announcements.id, id) });
    if (!old || (scope !== null && old.directorateId !== scope)) return fail("Bu duyuruyu düzenleme yetkiniz yok.");
    await db.update(schema.announcements).set(values).where(eq(schema.announcements.id, id));
    await audit(user.id, "announcement.update", "announcement", id, old, values);
  } else {
    const [row] = await db.insert(schema.announcements).values({ ...values, createdBy: user.id }).returning();
    await audit(user.id, "announcement.create", "announcement", row.id, undefined, values);
    revalidatePath("/dashboard/announcements");
    redirect(`/dashboard/announcements/${row.id}?saved=1`);
  }
  revalidatePath("/dashboard/announcements");
  return ok("Duyuru kaydedildi.");
}

export async function deleteAnnouncement(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await requireStaff(["admin", "manager", "staff"]);
  const id = Number(fd.get("id"));
  const old = await db.query.announcements.findFirst({ where: eq(schema.announcements.id, id) });
  const scope = scopeOf(user);
  if (!old || (scope !== null && old.directorateId !== scope)) return fail("Bu duyuruyu silme yetkiniz yok.");
  await db.delete(schema.announcements).where(eq(schema.announcements.id, id));
  await audit(user.id, "announcement.delete", "announcement", id, old, undefined);
  revalidatePath("/dashboard/announcements");
  redirect("/dashboard/announcements");
}
