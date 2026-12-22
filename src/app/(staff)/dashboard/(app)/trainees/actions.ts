"use server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { audit, requireStaff } from "@/server/auth";
import { personInScope } from "@/server/panel/scope";
import { normalizePhone } from "@/domain/phone";
import { OPS_ROLES } from "@/components/panel/nav";

export type ContactState = { ok?: string; error?: string };

export async function updateContact(_: ContactState, f: FormData): Promise<ContactState> {
  const user = await requireStaff(OPS_ROLES);
  const id = Number(f.get("id"));
  if (!id || !(await personInScope(user, id))) return { error: "Bu kişiyi düzenleme yetkiniz yok." };
  const rawPhone = String(f.get("phone") ?? "").trim();
  const phone = rawPhone ? normalizePhone(rawPhone) : null;
  if (rawPhone && !phone) return { error: "Cep telefonu geçersiz." };
  const email = String(f.get("email") ?? "").trim() || null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "E-posta geçersiz." };
  const old = await db.query.persons.findFirst({ where: eq(schema.persons.id, id) });
  if (!old) return { error: "Kişi bulunamadı." };
  const values = {
    phone,
    email,
    neighborhood: String(f.get("neighborhood") ?? "").trim() || null,
    address: String(f.get("address") ?? "").trim() || null,
    // A changed number is no longer verified.
    phoneVerifiedAt: phone === old.phone ? old.phoneVerifiedAt : null,
  };
  await db.update(schema.persons).set(values).where(eq(schema.persons.id, id));
  await audit(user.id, "person_contact_update", "person", id,
    { phone: old.phone, email: old.email, neighborhood: old.neighborhood, address: old.address },
    { phone, email: values.email, neighborhood: values.neighborhood, address: values.address });
  revalidatePath(`/dashboard/trainees/${id}`);
  return { ok: "İletişim bilgileri kaydedildi." };
}
