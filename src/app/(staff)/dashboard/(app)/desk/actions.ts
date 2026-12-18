"use server";
import { and, desc, eq, gte, inArray, isNotNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { ACTIVE_STATUSES } from "@/db/schema";
import { audit, clientIp, requireStaff } from "@/server/auth";
import { sendOtp, verifyOtp } from "@/server/otp";
import { tryCreateApplication } from "@/server/enrollment";
import { prepareDocuments } from "@/server/uploads";
import { loadGroupInScope, groupLabel, personInScope, RULE_ERROR_TR } from "@/server/panel/scope";
import { isValidTckn } from "@/domain/tckn";
import { normalizePhone } from "@/domain/phone";
import { isMinor } from "@/domain/age";
import { OPS_ROLES } from "@/components/panel/nav";

export type LookupResult =
  | { found: false }
  | {
      found: true;
      inScope: boolean;
      person: {
        firstName: string;
        lastName: string;
        birthDate: string | null;
        gender: "K" | "E" | null;
        phone: string | null;
        neighborhood: string | null;
        address: string | null;
        email: string | null;
      };
      activeApplications: number;
      guardian: { firstName: string; lastName: string; phone: string | null; relation: string } | null;
    };

/** Fills the desk form from an existing record. Returns contact details only for people the staff may see. */
export async function lookupPerson(idNo: string, foreign = false): Promise<LookupResult> {
  const user = await requireStaff(OPS_ROLES);
  const v = idNo.trim();
  if (!v) return { found: false };
  const p = await db.query.persons.findFirst({
    where: foreign ? eq(schema.persons.foreignIdNo, v) : eq(schema.persons.tckn, v),
  });
  if (!p) return { found: false };
  const inScope = await personInScope(user, p.id);
  const active = await db
    .select({ id: schema.applications.id })
    .from(schema.applications)
    .where(and(eq(schema.applications.personId, p.id), inArray(schema.applications.status, ACTIVE_STATUSES)));
  const g = await db
    .select({ gp: schema.persons, rel: schema.guardianships.relation })
    .from(schema.guardianships)
    .innerJoin(schema.persons, eq(schema.persons.id, schema.guardianships.guardianId))
    .where(eq(schema.guardianships.childId, p.id))
    .orderBy(desc(schema.guardianships.id))
    .limit(1);
  await audit(user.id, "person_lookup", "person", p.id);
  return {
    found: true,
    inScope,
    person: {
      // Identity fields help staff confirm the person in front of them; the ID card is checked anyway.
      firstName: p.firstName,
      lastName: p.lastName,
      birthDate: p.birthDate,
      gender: p.gender,
      // Contact details stay within the directorates the person has applied to.
      phone: inScope ? p.phone : null,
      neighborhood: p.neighborhood,
      address: inScope ? p.address : null,
      email: inScope ? p.email : null,
    },
    activeApplications: active.length,
    guardian: g[0]
      ? { firstName: g[0].gp.firstName, lastName: g[0].gp.lastName, phone: inScope ? g[0].gp.phone : null, relation: g[0].rel }
      : null,
  };
}

export async function deskSendCode(rawPhone: string) {
  await requireStaff(OPS_ROLES);
  const phone = normalizePhone(rawPhone);
  if (!phone) return { ok: false as const, error: "Geçerli bir cep telefonu girin." };
  const r = await sendOtp(phone, "desk", await clientIp());
  if (!r.ok) return { ok: false as const, error: "Bu numaraya çok fazla kod gönderildi. Birkaç dakika sonra deneyin." };
  return { ok: true as const, devCode: r.devCode };
}

export async function deskVerifyCode(rawPhone: string, code: string) {
  await requireStaff(OPS_ROLES);
  const phone = normalizePhone(rawPhone);
  if (!phone) return { ok: false as const, error: "Geçerli bir cep telefonu girin." };
  const r = await verifyOtp(phone, "desk", code);
  if (!r.ok)
    return {
      ok: false as const,
      error: r.error === "expired" ? "Kodun süresi doldu." : r.error === "too_many" ? "Çok fazla hatalı deneme." : "Kod hatalı.",
    };
  return { ok: true as const };
}

/** A desk code counts as verification only if it was consumed for this phone in the last 30 minutes. */
async function recentlyVerified(phone: string) {
  const row = await db.query.otpCodes.findFirst({
    where: and(
      eq(schema.otpCodes.phone, phone),
      eq(schema.otpCodes.purpose, "desk"),
      isNotNull(schema.otpCodes.consumedAt),
      gte(schema.otpCodes.consumedAt, new Date(Date.now() - 30 * 60_000)),
    ),
  });
  return Boolean(row);
}

export type DeskResult =
  | { ok: true; number: string; status: string; queueNo: number | null; name: string; group: string; phoneVerified: boolean }
  | { ok: false; errors: string[]; suggestions: { id: number; label: string }[] };

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function deskRegister(_: DeskResult | null, f: FormData): Promise<DeskResult> {
  const user = await requireStaff(OPS_ROLES);
  const errors: string[] = [];
  const noTc = f.get("noTc") === "on";
  const tckn = noTc ? null : s(f, "tckn");
  const foreignIdNo = noTc ? s(f, "foreignIdNo") : null;
  if (!noTc && !isValidTckn(tckn ?? "")) errors.push("TC kimlik numarası geçersiz.");
  if (noTc && !foreignIdNo) errors.push("Yabancı kimlik ya da pasaport numarasını girin.");
  const firstName = s(f, "firstName");
  const lastName = s(f, "lastName");
  const birthDate = s(f, "birthDate");
  const gender = s(f, "gender") as "K" | "E";
  if (!firstName || !lastName) errors.push("Ad ve soyad zorunlu.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || birthDate > new Date().toISOString().slice(0, 10)) errors.push("Doğum tarihi geçersiz.");
  if (gender !== "K" && gender !== "E") errors.push("Cinsiyet seçin.");
  const groupId = Number(f.get("groupId"));
  if (!groupId) errors.push("Grup seçin.");
  if (f.get("idSeen") !== "on") errors.push("Kimliği gördüğünüzü onaylayın.");
  if (f.get("privacy") !== "on") errors.push("Aydınlatma metni onayı zorunlu.");

  const minor = /^\d{4}-\d{2}-\d{2}$/.test(birthDate) && isMinor(birthDate);
  const ownPhoneRaw = s(f, "phone");
  const ownPhone = ownPhoneRaw ? normalizePhone(ownPhoneRaw) : null;
  if (ownPhoneRaw && !ownPhone) errors.push("Cep telefonu geçersiz.");
  let guardian = null as null | { firstName: string; lastName: string; relation: string; phone: string };
  if (minor) {
    const gp = normalizePhone(s(f, "guardianPhone"));
    if (!s(f, "guardianFirstName") || !s(f, "guardianLastName") || !s(f, "relation")) errors.push("18 yaş altı için veli adı, soyadı ve yakınlığı zorunlu.");
    if (!gp) errors.push("Velinin cep telefonu geçersiz.");
    if (gp) guardian = { firstName: s(f, "guardianFirstName"), lastName: s(f, "guardianLastName"), relation: s(f, "relation"), phone: gp };
  } else if (!ownPhone) errors.push("Cep telefonu zorunlu.");
  // Only adults give an emergency contact; the guardian covers minors. Whether it is required is
  // decided by the registration rules in createApplication.
  let emergency = null as null | { name: string; relation: string; phone: string };
  if (!minor && (s(f, "emergencyName") || s(f, "emergencyPhone"))) {
    const ep = normalizePhone(s(f, "emergencyPhone"));
    if (s(f, "emergencyName").length < 3 || !s(f, "emergencyRelation")) errors.push("Acil durum kişisinin adı soyadı ve yakınlığı zorunlu.");
    if (!ep) errors.push("Acil durum kişisinin telefonu geçersiz.");
    else if (ep === ownPhone) errors.push("Acil durum kişisinin telefonu kursiyerinkinden farklı olmalı.");
    if (ep) emergency = { name: s(f, "emergencyName").slice(0, 80), relation: s(f, "emergencyRelation").slice(0, 30), phone: ep };
  }
  const docs = await prepareDocuments(f.getAll("documents").filter((x) => x instanceof File));
  if (!docs.ok)
    errors.push({ too_many: "En çok 3 belge yüklenebilir.", too_big: "Belge başına en çok 2 MB yüklenebilir.", bad_type: "Belgeler PDF, JPG, PNG ya da WebP olmalı." }[docs.error]);
  if (errors.length || !docs.ok) return { ok: false, errors, suggestions: [] };

  const { g, c } = await loadGroupInScope(user, groupId);
  const contactPhone = (minor ? guardian!.phone : ownPhone)!;
  const phoneVerified = await recentlyVerified(contactPhone);

  const r = await tryCreateApplication({
    groupId,
    channel: "desk",
    enteredBy: user.id,
    person: {
      tckn,
      foreignIdNo,
      firstName,
      lastName,
      birthDate,
      gender,
      phone: ownPhone,
      email: s(f, "email") || null,
      neighborhood: s(f, "neighborhood") || null,
      address: s(f, "address") || null,
    },
    guardian,
    contactPhone,
    phoneVerified,
    idSeen: true,
    consents: { privacy: true, photoVideo: f.get("photoVideo") === "yes", smsAnnouncements: f.get("smsAnnouncements") === "yes" },
    healthDeclared: f.get("health") === "on",
    healthNote: s(f, "healthNote").slice(0, 500) || null,
    emergency,
    documents: docs.docs,
    educationConfirmed: f.get("education") === "on",
  });

  if (!r.ok) {
    const sug = r.suggestions.length
      ? await db
          .select({ g: schema.groups, c: schema.courses, center: schema.centers })
          .from(schema.groups)
          .innerJoin(schema.courses, eq(schema.courses.id, schema.groups.courseId))
          .leftJoin(schema.centers, eq(schema.centers.id, schema.groups.centerId))
          .where(and(inArray(schema.groups.id, r.suggestions), eq(schema.courses.directorateId, c.directorateId)))
      : [];
    const genderTr = { K: "kadın", E: "erkek", mixed: "karma" } as const;
    return {
      ok: false,
      errors: r.errors.map((e) =>
        e === "gender" ? `Bu grup yalnız ${genderTr[g.gender ?? c.gender]} katılımcılar için.` : (RULE_ERROR_TR[e] ?? e),
      ),
      suggestions: sug.map((x) => ({ id: x.g.id, label: groupLabel(x.c, x.g, x.center) })),
    };
  }
  await audit(user.id, "desk_register", "application", r.result.id, undefined, { groupId, status: r.result.status, phoneVerified });
  revalidatePath("/dashboard/applications");
  const STATUS = { enrolled: "Kesin kayıt", waitlist: "Yedek", pending: "Ön kayıt (kura bekliyor)", invited: "Davet edildi", principal: "Asil" } as Record<string, string>;
  return {
    ok: true,
    number: r.result.number,
    status: STATUS[r.result.status] ?? r.result.status,
    queueNo: r.result.queueNo,
    name: `${firstName} ${lastName}`,
    group: groupLabel(c, g, null),
    phoneVerified,
  };
}
