"use server";
import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { isValidTckn } from "@/domain/tckn";
import { normalizePhone } from "@/domain/phone";
import { sendOtp, verifyOtp } from "@/server/otp";
import { citizenLogout, clientIp, getCitizenPhone, startCitizenSession } from "@/server/auth";
import { cancelApplication, tryCreateApplication, type RuleError } from "@/server/enrollment";
import { prepareDocuments } from "@/server/uploads";

export type OtpState = { ok: true; devCode?: string } | { ok: false; error: "invalid_phone" | "rate_limited" };

export async function sendApplyOtp(rawPhone: string): Promise<OtpState> {
  const phone = normalizePhone(rawPhone);
  if (!phone) return { ok: false, error: "invalid_phone" };
  const r = await sendOtp(phone, "apply", await clientIp());
  return r.ok ? { ok: true, devCode: r.devCode } : { ok: false, error: "rate_limited" };
}

export async function verifyApplyOtp(rawPhone: string, code: string) {
  const phone = normalizePhone(rawPhone);
  if (!phone) return { ok: false as const, error: "invalid" as const };
  const r = await verifyOtp(phone, "apply", code);
  if (r.ok) await startCitizenSession(phone);
  return r;
}

/** True when the browser already holds a verified session for this phone (e.g. second child). */
export async function phoneAlreadyVerified(rawPhone: string) {
  const phone = normalizePhone(rawPhone);
  return !!phone && (await getCitizenPhone()) === phone;
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const ApplySchema = z.object({
  groupId: z.number().int().positive(),
  tckn: z.string().refine(isValidTckn),
  firstName: z.string().trim().min(2).max(60),
  lastName: z.string().trim().min(2).max(60),
  birthDate: isoDate,
  gender: z.enum(["K", "E"]),
  guardian: z
    .object({
      firstName: z.string().trim().min(2).max(60),
      lastName: z.string().trim().min(2).max(60),
      relation: z.string().trim().min(2).max(30),
    })
    .nullable(),
  phone: z.string(),
  neighborhood: z.string().max(80).optional(),
  address: z.string().max(300).optional(),
  email: z.union([z.literal(""), z.email()]).optional(),
  privacy: z.boolean(),
  photoVideo: z.boolean(),
  smsAnnouncements: z.boolean(),
  healthDeclared: z.boolean(),
  healthNote: z.string().max(500).optional(),
  emergency: z
    .object({
      name: z.string().trim().min(3).max(80),
      relation: z.string().trim().min(2).max(30),
      phone: z.string(),
    })
    .nullable()
    .optional(),
  educationConfirmed: z.boolean(),
});

export type ApplyPayload = z.infer<typeof ApplySchema>;
export type ApplyResult =
  | { ok: true; number: string; status: string; queueNo: number | null; inviteExpiresAt: string | null; center: string | null }
  | { ok: false; errors: (RuleError | "invalid" | "verify_first" | "generic" | "documents_invalid")[]; suggestions: number[] };

/** Files travel in a FormData next to the JSON payload, since only FormData carries File objects. */
export async function submitApplication(payload: ApplyPayload, files?: FormData): Promise<ApplyResult> {
  const parsed = ApplySchema.safeParse(payload);
  if (!parsed.success) return { ok: false, errors: ["invalid"], suggestions: [] };
  const p = parsed.data;
  const phone = normalizePhone(p.phone);
  if (!phone || (await getCitizenPhone()) !== phone) return { ok: false, errors: ["verify_first"], suggestions: [] };
  const minor = !!p.guardian;
  const emergencyPhone = p.emergency ? normalizePhone(p.emergency.phone) : null;
  if (p.emergency && (!emergencyPhone || emergencyPhone === phone)) return { ok: false, errors: ["invalid"], suggestions: [] };
  const docs = await prepareDocuments(files instanceof FormData ? files.getAll("documents").filter((f) => f instanceof File) : []);
  if (!docs.ok) return { ok: false, errors: ["documents_invalid"], suggestions: [] };
  try {
    const r = await tryCreateApplication({
      groupId: p.groupId,
      channel: "online",
      person: {
        tckn: p.tckn,
        firstName: p.firstName,
        lastName: p.lastName,
        birthDate: p.birthDate,
        gender: p.gender,
        // For minors the verified phone belongs to the guardian, not the child.
        phone: minor ? null : phone,
        email: p.email || null,
        neighborhood: p.neighborhood || null,
        address: p.address || null,
      },
      guardian: p.guardian ? { ...p.guardian, phone } : null,
      contactPhone: phone,
      phoneVerified: true,
      consents: { privacy: p.privacy, photoVideo: p.photoVideo, smsAnnouncements: p.smsAnnouncements },
      healthDeclared: p.healthDeclared,
      healthNote: p.healthNote ?? null,
      emergency: p.emergency && emergencyPhone ? { name: p.emergency.name, relation: p.emergency.relation, phone: emergencyPhone } : null,
      documents: docs.docs,
      educationConfirmed: p.educationConfirmed,
    });
    if (!r.ok) return { ok: false, errors: r.errors, suggestions: r.suggestions };
    const app = await db.query.applications.findFirst({ where: eq(schema.applications.id, r.result.id) });
    const group = await db.query.groups.findFirst({ where: eq(schema.groups.id, p.groupId) });
    const center = group?.centerId ? await db.query.centers.findFirst({ where: eq(schema.centers.id, group.centerId) }) : null;
    revalidatePath("/[locale]", "layout");
    return {
      ok: true,
      number: r.result.number,
      status: r.result.status,
      queueNo: r.result.queueNo,
      inviteExpiresAt: app?.inviteExpiresAt?.toISOString() ?? null,
      center: center?.name ?? null,
    };
  } catch (e) {
    console.error("[apply]", (e as Error).message);
    return { ok: false, errors: ["generic"], suggestions: [] };
  }
}

// ---- Başvurularım ---------------------------------------------------------------------------

export type LookupState = { ok: true; devCode?: string } | { ok: false; error: "invalid_tckn" | "rate_limited" };

export async function requestLookup(tckn: string): Promise<LookupState> {
  if (!isValidTckn(tckn)) return { ok: false, error: "invalid_tckn" };
  const person = await db.query.persons.findFirst({ where: eq(schema.persons.tckn, tckn) });
  const app = person
    ? await db.query.applications.findFirst({
        where: eq(schema.applications.personId, person.id),
        orderBy: desc(schema.applications.id),
      })
    : undefined;
  // Same answer whether or not the number is known (no phone hint, no "not found"), so the form
  // cannot be used to probe who applied.
  if (!app) return { ok: true };
  const r = await sendOtp(app.contactPhone, "lookup", await clientIp());
  if (!r.ok) return { ok: true };
  return { ok: true, devCode: r.devCode };
}

export async function verifyLookup(tckn: string, code: string) {
  if (!isValidTckn(tckn)) return { ok: false as const, error: "invalid" as const };
  const person = await db.query.persons.findFirst({ where: eq(schema.persons.tckn, tckn) });
  const app = person
    ? await db.query.applications.findFirst({ where: eq(schema.applications.personId, person.id), orderBy: desc(schema.applications.id) })
    : undefined;
  if (!app) return { ok: false as const, error: "invalid" as const };
  const r = await verifyOtp(app.contactPhone, "lookup", code);
  if (r.ok) await startCitizenSession(app.contactPhone);
  return r;
}

export async function cancelMyApplication(id: number) {
  const phone = await getCitizenPhone();
  if (!phone) return { ok: false as const };
  const app = await db.query.applications.findFirst({
    where: and(eq(schema.applications.id, id), eq(schema.applications.contactPhone, phone)),
  });
  if (!app || !["pending", "principal", "waitlist", "invited", "enrolled"].includes(app.status)) return { ok: false as const };
  await cancelApplication(id, null, "Vatandaş vazgeçti");
  revalidatePath("/[locale]/my-applications", "page");
  return { ok: true as const };
}

export async function citizenSignOut() {
  await citizenLogout();
  revalidatePath("/[locale]/my-applications", "page");
}

export async function suggestionCards(ids: number[], locale: "tr" | "kmr" | "zza") {
  const { getGroupsByIds } = await import("@/server/catalog");
  const rows = await getGroupsByIds(ids.slice(0, 4).filter((n) => Number.isInteger(n)), locale);
  return rows.map((r) => ({
    id: r.id,
    courseName: r.courseName,
    label: r.label,
    center: r.center?.name ?? null,
    days: r.days,
    start: r.start,
    end: r.end,
    daysNote: r.daysNote,
    state: r.state,
  }));
}
