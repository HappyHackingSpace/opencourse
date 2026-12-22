"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import type { RequirementKind, RequirementLevel, Role, RuleScope, ServiceTile } from "@/db/schema";
import { audit, hashPassword, passwordProblem, requireStaff, type StaffUser } from "@/server/auth";
import { normalizePhone } from "@/domain/phone";
import { fail, ok, type ActionResult } from "@/server/panel/result";
import { MAX_LOGO_BYTES, saveLogo, sniffImage } from "@/server/uploads";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const opt = (fd: FormData, k: string) => str(fd, k) || null;
const num = (fd: FormData, k: string) => (str(fd, k) === "" ? null : Number(str(fd, k)));
const bool = (fd: FormData, k: string) => fd.get(k) === "on";
// Colours end up in inline styles and CSS variables, so only plain hex values are accepted.
const hexColor = (fd: FormData, k: string) => {
  const v = str(fd, k);
  return /^#[0-9a-fA-F]{6}$/.test(v) ? v : null;
};
const done = (msg: string) => {
  revalidatePath("/dashboard/settings");
  return ok(msg);
};

const tempPassword = () => {
  const a = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return [...randomBytes(12)].map((b) => a[b % a.length]).join("");
};

const localized = (fd: FormData, base: string) =>
  Object.fromEntries(
    (["tr", "kmr", "zza"] as const).map((l) => [l, str(fd, `${base}${l[0].toUpperCase()}${l.slice(1)}`)]).filter(([, v]) => v),
  ) as Partial<Record<"tr" | "kmr" | "zza", string>>;

// ---- Users ---------------------------------------------------------------------------------

const ROLES: Role[] = ["admin", "manager", "staff", "instructor", "executive"];

type User = typeof schema.users.$inferSelect;
// Managers run their own desk: only staff and instructors of their own directorate.
const canManage = (me: StaffUser, u: Pick<User, "role" | "directorateId">) =>
  me.role === "admin" || (u.directorateId === me.directorateId && ["staff", "instructor"].includes(u.role));
// Never write the password hash into the audit log.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const auditSafe = ({ passwordHash: _p, ...rest }: User) => rest;

export async function saveUser(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const me = await requireStaff(["admin", "manager"]);
  const id = num(fd, "id");
  const role = str(fd, "role") as Role;
  if (!ROLES.includes(role)) return fail("Rol geçersiz.");
  let directorateId = num(fd, "directorateId");
  if (me.role === "manager") {
    // Managers run their own desk: they may add staff and instructors, only in their directorate.
    if (!["staff", "instructor"].includes(role)) return fail("Yalnız kayıt personeli ya da eğitmen ekleyebilirsiniz.");
    directorateId = me.directorateId;
  }
  if (["manager", "staff", "instructor"].includes(role) && !directorateId) return fail("Bu rol için müdürlük seçin.");
  if (["admin", "executive"].includes(role)) directorateId = null;
  const username = str(fd, "username").toLocaleLowerCase("tr");
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) return fail("Kullanıcı adı 3-40 karakter; harf, rakam, nokta, tire.");
  const fullName = str(fd, "fullName");
  if (!fullName) return fail("Ad soyad zorunlu.");
  const phoneRaw = str(fd, "phone");
  const phone = phoneRaw ? normalizePhone(phoneRaw) : null;
  if (phoneRaw && !phone) return fail("Telefon geçersiz (05XX XXX XX XX).");
  if (!phone) return fail("İki aşamalı giriş için cep telefonu zorunlu.");
  const instructorId = role === "instructor" ? num(fd, "instructorId") : null;
  if (role === "instructor" && !instructorId) return fail("Eğitmen kullanıcısını bir eğitmen kaydına bağlayın.");
  const values = { username, fullName, role, directorateId, phone, instructorId, active: bool(fd, "active") };

  const clash = await db.query.users.findFirst({ where: eq(schema.users.username, username) });
  if (clash && clash.id !== id) return fail("Bu kullanıcı adı kullanılıyor.");

  if (id) {
    const old = await db.query.users.findFirst({ where: eq(schema.users.id, id) });
    if (!old) return fail("Kullanıcı bulunamadı.");
    if (!canManage(me, old)) return fail("Bu kullanıcıyı düzenleme yetkiniz yok.");
    if (old.id === me.id && !values.active) return fail("Kendi hesabınızı pasif yapamazsınız.");
    await db.update(schema.users).set(values).where(eq(schema.users.id, id));
    await audit(me.id, "user.update", "user", id, auditSafe(old), values);
    return done("Kullanıcı güncellendi.");
  }
  const pw = tempPassword();
  const [row] = await db.insert(schema.users).values({ ...values, passwordHash: await hashPassword(pw) }).returning();
  await audit(me.id, "user.create", "user", row.id, undefined, values);
  revalidatePath("/dashboard/settings");
  return ok(`Kullanıcı oluşturuldu. Geçici parola: ${pw} (bir kez gösterilir; kişiye güvenli yoldan iletin).`, { password: pw });
}

export async function resetPassword(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const me = await requireStaff(["admin", "manager"]);
  const id = Number(fd.get("id"));
  const u = await db.query.users.findFirst({ where: eq(schema.users.id, id) });
  if (!u) return fail("Kullanıcı bulunamadı.");
  if (!canManage(me, u)) return fail("Bu kullanıcının parolasını sıfırlama yetkiniz yok.");
  const pw = tempPassword();
  await db.update(schema.users).set({ passwordHash: await hashPassword(pw) }).where(eq(schema.users.id, id));
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, id));
  await audit(me.id, "user.password_reset", "user", id);
  return ok(`Yeni geçici parola: ${pw} (bir kez gösterilir). Açık oturumları kapatıldı.`, { password: pw });
}

export async function setPassword(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const me = await requireStaff(["admin", "manager"]);
  const id = Number(fd.get("id"));
  const u = await db.query.users.findFirst({ where: eq(schema.users.id, id) });
  if (!u) return fail("Kullanıcı bulunamadı.");
  if (!canManage(me, u)) return fail("Bu kullanıcının parolasını değiştirme yetkiniz yok.");
  // Here the user's sessions are all closed, which would log you out of your own.
  if (u.id === me.id) return fail("Kendi parolanızı Hesabım sayfasından değiştirin.");
  const problem = passwordProblem(String(fd.get("password") ?? ""), String(fd.get("password2") ?? ""), u.username);
  if (problem) return fail(problem);
  await db.update(schema.users).set({ passwordHash: await hashPassword(String(fd.get("password"))) }).where(eq(schema.users.id, id));
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, id));
  await audit(me.id, "user.password_set", "user", id);
  return ok("Parola değiştirildi. Kullanıcının açık oturumları kapatıldı.");
}

export type UserBulkOp = "activate" | "deactivate" | "delete";

export async function bulkUsers(ids: number[], op: UserBulkOp): Promise<ActionResult> {
  const me = await requireStaff(["admin", "manager"]);
  if (!["activate", "deactivate", "delete"].includes(op)) return fail("Geçersiz işlem.");
  const wanted = [...new Set(ids.map(Number).filter(Number.isInteger))].slice(0, 500);
  if (!wanted.length) return fail("Kullanıcı seçin.");
  const rows = await db.select().from(schema.users).where(inArray(schema.users.id, wanted));
  const targets = rows.filter((u) => u.id !== me.id && canManage(me, u));
  if (!targets.length) return fail("Seçilen kullanıcılar üzerinde yetkiniz yok. Kendi hesabınız seçilemez.");
  const targetIds = targets.map((u) => u.id);

  await db.transaction(async (tx) => {
    if (op === "activate") {
      await tx.update(schema.users).set({ active: true }).where(inArray(schema.users.id, targetIds));
    } else {
      await tx.delete(schema.sessions).where(inArray(schema.sessions.userId, targetIds));
      if (op === "deactivate") await tx.update(schema.users).set({ active: false }).where(inArray(schema.users.id, targetIds));
      else {
        await tx.update(schema.directorates).set({ responsibleUserId: null }).where(inArray(schema.directorates.responsibleUserId, targetIds));
        await tx.delete(schema.users).where(inArray(schema.users.id, targetIds));
      }
    }
  });
  // The audit entry keeps who the account was, so past records stay readable after a delete.
  for (const u of targets) await audit(me.id, `user.${op}`, "user", u.id, auditSafe(u), op === "delete" ? undefined : { active: op === "activate" });

  revalidatePath("/dashboard/settings");
  const verb = { activate: "aktif yapıldı", deactivate: "pasif yapıldı", delete: "silindi" }[op];
  const skipped = wanted.length - targets.length;
  return ok(`${targets.length} kullanıcı ${verb}.${skipped ? ` ${skipped} kullanıcı atlandı (yetki dışı ya da kendi hesabınız).` : ""}`);
}

// ---- Directorates, centers, categories, instructors (admin) --------------------------------

export async function saveDirectorate(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const me = await requireStaff(["admin"]);
  const id = num(fd, "id");
  const code = str(fd, "code").toLocaleUpperCase("tr").replace(/[^A-Z0-9_]/g, "");
  if (!code) return fail("Kod zorunlu (ör. SAGLIK).");
  if (!str(fd, "nameTr")) return fail("Türkçe ad zorunlu.");
  if (str(fd, "color") && !hexColor(fd, "color")) return fail("Renk #RRGGBB biçiminde olmalı.");
  const titles = fd.getAll("svc_titleTr").map(String);
  const services: ServiceTile[] = titles
    .map((t, i) => ({
      icon: String(fd.getAll("svc_icon")[i] ?? "sparkles") || "sparkles",
      titleTr: t.trim(),
      titleKmr: String(fd.getAll("svc_titleKmr")[i] ?? "").trim() || undefined,
      titleZza: String(fd.getAll("svc_titleZza")[i] ?? "").trim() || undefined,
    }))
    .filter((s) => s.titleTr);
  const values = {
    code,
    nameTr: str(fd, "nameTr"),
    nameKmr: opt(fd, "nameKmr"),
    nameZza: opt(fd, "nameZza"),
    shortTr: opt(fd, "shortTr"),
    shortKmr: opt(fd, "shortKmr"),
    shortZza: opt(fd, "shortZza"),
    aboutTr: opt(fd, "aboutTr"),
    aboutKmr: opt(fd, "aboutKmr"),
    aboutZza: opt(fd, "aboutZza"),
    phone: opt(fd, "phone"),
    color: hexColor(fd, "color"),
    responsibleUserId: num(fd, "responsibleUserId"),
    active: bool(fd, "active"),
    services,
  };
  const clash = await db.query.directorates.findFirst({ where: eq(schema.directorates.code, code) });
  if (clash && clash.id !== id) return fail("Bu kod başka bir müdürlükte kullanılıyor.");
  if (id) {
    const old = await db.query.directorates.findFirst({ where: eq(schema.directorates.id, id) });
    await db.update(schema.directorates).set(values).where(eq(schema.directorates.id, id));
    await audit(me.id, "directorate.update", "directorate", id, old, values);
    return done("Müdürlük güncellendi.");
  }
  const [row] = await db.insert(schema.directorates).values(values).returning();
  await audit(me.id, "directorate.create", "directorate", row.id, undefined, values);
  return done("Müdürlük eklendi. Kullanıcı, merkez ve kurslarını tanımlayabilirsiniz.");
}

export async function saveCenter(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const me = await requireStaff(["admin"]);
  const id = num(fd, "id");
  const code = str(fd, "code").toLocaleUpperCase("tr").replace(/[^A-Z0-9_]/g, "");
  if (!code || !str(fd, "name")) return fail("Kod ve ad zorunlu.");
  const lat = num(fd, "lat");
  const lng = num(fd, "lng");
  if ((lat != null && (lat < -90 || lat > 90)) || (lng != null && (lng < -180 || lng > 180))) return fail("Konum geçersiz.");
  const values = {
    code,
    name: str(fd, "name"),
    directorateId: num(fd, "directorateId"),
    address: opt(fd, "address"),
    neighborhood: opt(fd, "neighborhood"),
    lat,
    lng,
    phone: opt(fd, "phone"),
    openHours: opt(fd, "openHours"),
    accessibilityNote: opt(fd, "accessibilityNote"),
    services: str(fd, "services").split("\n").map((s) => s.trim()).filter(Boolean),
    note: opt(fd, "note"),
    active: bool(fd, "active"),
  };
  const clash = await db.query.centers.findFirst({ where: eq(schema.centers.code, code) });
  if (clash && clash.id !== id) return fail("Bu kod başka bir merkezde kullanılıyor.");
  if (id) {
    const old = await db.query.centers.findFirst({ where: eq(schema.centers.id, id) });
    await db.update(schema.centers).set(values).where(eq(schema.centers.id, id));
    await audit(me.id, "center.update", "center", id, old, values);
    return done("Merkez güncellendi.");
  }
  const [row] = await db.insert(schema.centers).values(values).returning();
  await audit(me.id, "center.create", "center", row.id, undefined, values);
  return done("Merkez eklendi.");
}

export async function saveCategory(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const me = await requireStaff(["admin"]);
  const id = num(fd, "id");
  const nameTr = str(fd, "nameTr");
  if (!nameTr) return fail("Türkçe ad zorunlu.");
  const slug =
    str(fd, "slug") ||
    nameTr
      .toLocaleLowerCase("tr")
      .replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  const values = {
    slug,
    nameTr,
    nameKmr: opt(fd, "nameKmr"),
    nameZza: opt(fd, "nameZza"),
    icon: str(fd, "icon") || "sparkles",
    sortOrder: num(fd, "sortOrder") ?? 0,
  };
  const clash = await db.query.categories.findFirst({ where: eq(schema.categories.slug, slug) });
  if (clash && clash.id !== id) return fail("Bu kısa ad kullanılıyor.");
  if (id) {
    const old = await db.query.categories.findFirst({ where: eq(schema.categories.id, id) });
    await db.update(schema.categories).set(values).where(eq(schema.categories.id, id));
    await audit(me.id, "category.update", "category", id, old, values);
    return done("Kategori güncellendi.");
  }
  const [row] = await db.insert(schema.categories).values(values).returning();
  await audit(me.id, "category.create", "category", row.id, undefined, values);
  return done("Kategori eklendi.");
}

export async function saveInstructor(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const me = await requireStaff(["admin", "manager"]);
  const id = num(fd, "id");
  const fullName = str(fd, "fullName");
  if (!fullName) return fail("Ad soyad zorunlu.");
  const directorateId = me.role === "manager" ? me.directorateId! : num(fd, "directorateId");
  if (!directorateId) return fail("Müdürlük seçin.");
  const phoneRaw = str(fd, "phone");
  const phone = phoneRaw ? normalizePhone(phoneRaw) : null;
  if (phoneRaw && !phone) return fail("Telefon geçersiz.");
  const values = {
    fullName,
    branches: opt(fd, "branches"),
    directorateId,
    phone,
    showOnSite: bool(fd, "showOnSite"),
    photoConsent: bool(fd, "photoConsent"),
  };
  if (id) {
    const old = await db.query.instructors.findFirst({ where: eq(schema.instructors.id, id) });
    if (!old || (me.role === "manager" && old.directorateId !== me.directorateId)) return fail("Bu eğitmeni düzenleme yetkiniz yok.");
    await db.update(schema.instructors).set(values).where(eq(schema.instructors.id, id));
    await audit(me.id, "instructor.update", "instructor", id, old, values);
    return done("Eğitmen güncellendi.");
  }
  const [row] = await db.insert(schema.instructors).values(values).returning();
  await audit(me.id, "instructor.create", "instructor", row.id, undefined, values);
  return done("Eğitmen eklendi.");
}

// ---- SMS templates ----------------------------------------------------------------------------

export async function saveTemplate(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const me = await requireStaff(["admin", "manager"]);
  const key = str(fd, "key");
  const body = str(fd, "body");
  if (!key || !body) return fail("Şablon metni boş olamaz.");
  // Admin edits the system default; a manager saves an override for their own directorate.
  const directorateId = me.role === "admin" ? num(fd, "directorateId") : me.directorateId;
  const base = await db.query.smsTemplates.findFirst({ where: and(eq(schema.smsTemplates.key, key)) });
  if (!base) return fail("Şablon bulunamadı.");
  const existing = await db
    .select()
    .from(schema.smsTemplates)
    .where(and(eq(schema.smsTemplates.key, key), directorateId ? eq(schema.smsTemplates.directorateId, directorateId) : undefined))
    .then((r) => r.find((x) => x.directorateId === (directorateId ?? null)));
  if (existing) {
    await db.update(schema.smsTemplates).set({ body }).where(eq(schema.smsTemplates.id, existing.id));
    await audit(me.id, "sms_template.update", "sms_template", existing.id, { body: existing.body }, { body });
  } else {
    const [row] = await db.insert(schema.smsTemplates).values({ key, directorateId, name: base.name, body }).returning();
    await audit(me.id, "sms_template.override", "sms_template", row.id, undefined, { key, directorateId, body });
  }
  return done(directorateId ? "Müdürlüğünüze özel şablon kaydedildi." : "Varsayılan şablon güncellendi.");
}

export async function resetTemplate(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const me = await requireStaff(["admin", "manager"]);
  const id = Number(fd.get("id"));
  const t = await db.query.smsTemplates.findFirst({ where: eq(schema.smsTemplates.id, id) });
  if (!t || !t.directorateId) return fail("Özel şablon bulunamadı.");
  if (me.role === "manager" && t.directorateId !== me.directorateId) return fail("Yetkiniz yok.");
  await db.delete(schema.smsTemplates).where(eq(schema.smsTemplates.id, id));
  await audit(me.id, "sms_template.reset", "sms_template", id, t, undefined);
  return done("Varsayılan şablona dönüldü.");
}

// ---- General settings -----------------------------------------------------------------------

export async function saveGeneral(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const me = await requireStaff(["admin"]);
  const n = (k: string, min: number, max: number) => {
    const v = Number(str(fd, k));
    return Number.isFinite(v) && v >= min && v <= max ? v : null;
  };
  const values = {
    neighborhoods: str(fd, "neighborhoods").split("\n").map((s) => s.trim()).filter(Boolean),
    bulkSmsApprovalThreshold: n("bulkSmsApprovalThreshold", 1, 100000),
    defaultConfirmHours: n("defaultConfirmHours", 1, 720),
    defaultMaxCoursesPerPerson: n("defaultMaxCoursesPerPerson", 1, 20),
    retentionYears: n("retentionYears", 1, 30),
    mainSiteUrl: str(fd, "mainSiteUrl"),
    contactPhone: str(fd, "contactPhone"),
    contactEmail: str(fd, "contactEmail"),
    orgName: localized(fd, "orgName"),
    orgShortName: str(fd, "orgShortName"),
    heroTitle: localized(fd, "heroTitle"),
  };
  if (!values.orgName.tr) return fail("Kurumun Türkçe adı zorunlu.");
  for (const [k, v] of Object.entries(values)) if (v === null) return fail(`Geçersiz değer: ${k}`);
  if (values.mainSiteUrl && !/^https?:\/\//.test(values.mainSiteUrl)) return fail("Ana site adresi http(s):// ile başlamalı.");
  const old = Object.fromEntries((await db.select().from(schema.settings)).map((r) => [r.key, r.value]));
  for (const [key, value] of Object.entries(values))
    await db.insert(schema.settings).values({ key, value }).onConflictDoUpdate({ target: schema.settings.key, set: { value } });
  await audit(me.id, "settings.update", "settings", null, old, values);
  return done("Genel ayarlar kaydedildi.");
}

export async function saveLogoAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const me = await requireStaff(["admin"]);
  const file = fd.get("logo");
  if (!(file instanceof File) || !file.size) return fail("Bir logo dosyası seçin.");
  if (file.size > MAX_LOGO_BYTES) return fail("Logo en fazla 500 KB olabilir.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffImage(bytes);
  if (!type) return fail("Logo PNG, JPEG ya da WebP olmalı.");
  await saveLogo(bytes, type);
  const version = Date.now();
  await db.insert(schema.settings).values({ key: "logoVersion", value: version }).onConflictDoUpdate({ target: schema.settings.key, set: { value: version } });
  await audit(me.id, "settings.logo", "settings", null, undefined, { type, bytes: bytes.length });
  revalidatePath("/", "layout");
  return ok("Logo güncellendi.");
}

// ---- Registration rules --------------------------------------------------------------------

const KINDS: RequirementKind[] = ["health", "contact", "documents"];
const LEVELS: RequirementLevel[] = ["optional", "required"];
const SCOPES: RuleScope[] = ["all", "directorate", "category", "center", "course"];

/** Managers may only shape their own directorate; a category or "all" rule would reach others too. */
async function canManageRule(me: StaffUser, scope: RuleScope, scopeId: number | null): Promise<boolean> {
  if (me.role === "admin") return true;
  if (!me.directorateId || scopeId === null) return false;
  if (scope === "directorate") return scopeId === me.directorateId;
  if (scope === "center") {
    const c = await db.query.centers.findFirst({ where: eq(schema.centers.id, scopeId) });
    return c?.directorateId === me.directorateId;
  }
  if (scope === "course") {
    const c = await db.query.courses.findFirst({ where: eq(schema.courses.id, scopeId) });
    return c?.directorateId === me.directorateId;
  }
  return false;
}

const rulesChanged = (msg: string) => {
  revalidatePath("/[locale]", "layout");
  return done(msg);
};

export async function saveRule(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const me = await requireStaff(["admin", "manager"]);
  const id = num(fd, "id");
  const kind = str(fd, "kind") as RequirementKind;
  const level = str(fd, "level") as RequirementLevel;
  const [scopeRaw, scopeIdRaw] = str(fd, "target").split(":");
  const scope = scopeRaw as RuleScope;
  const scopeId = scope === "all" ? null : Number(scopeIdRaw);
  if (!KINDS.includes(kind) || !LEVELS.includes(level) || !SCOPES.includes(scope) || (scope !== "all" && !Number.isInteger(scopeId)))
    return fail("Kural eksik: ne istendiğini, ne kadar zorunlu olduğunu ve nereye uygulanacağını seçin.");
  if (!(await canManageRule(me, scope, scopeId))) return fail("Bu kapsamda kural ekleme yetkiniz yok.");
  const values = {
    kind, level, scope, scopeId,
    textTr: kind === "contact" ? null : opt(fd, "textTr")?.slice(0, 4000) ?? null,
    textKmr: kind === "contact" ? null : opt(fd, "textKmr")?.slice(0, 4000) ?? null,
    textZza: kind === "contact" ? null : opt(fd, "textZza")?.slice(0, 4000) ?? null,
  };
  if (id) {
    const old = await db.query.requirementRules.findFirst({ where: eq(schema.requirementRules.id, id) });
    if (!old || !(await canManageRule(me, old.scope, old.scopeId))) return fail("Kural bulunamadı.");
    await db.update(schema.requirementRules).set(values).where(eq(schema.requirementRules.id, id));
    await audit(me.id, "requirement_rule.update", "requirement_rule", id, old, values);
    return rulesChanged("Kural güncellendi.");
  }
  const [row] = await db.insert(schema.requirementRules).values(values).returning();
  await audit(me.id, "requirement_rule.create", "requirement_rule", row.id, undefined, values);
  return rulesChanged("Kural eklendi.");
}

export async function deleteRule(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const me = await requireStaff(["admin", "manager"]);
  const id = num(fd, "id");
  const old = id ? await db.query.requirementRules.findFirst({ where: eq(schema.requirementRules.id, id) }) : null;
  if (!old || !(await canManageRule(me, old.scope, old.scopeId))) return fail("Kural bulunamadı.");
  await db.delete(schema.requirementRules).where(eq(schema.requirementRules.id, old.id));
  await audit(me.id, "requirement_rule.delete", "requirement_rule", old.id, old, undefined);
  return rulesChanged("Kural silindi.");
}
