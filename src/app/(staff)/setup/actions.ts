"use server";
import { redirect } from "next/navigation";
import { count } from "drizzle-orm";
import { db, schema } from "@/db";
import { locales, type Locale } from "@/i18n/config";
import { normalizePhone } from "@/domain/phone";
import { audit, hashPassword, passwordProblem } from "@/server/auth";
import { SMS_TEMPLATE_DEFAULTS, sendSms } from "@/server/sms";
import { DEFAULT_CATEGORIES } from "@/domain/categories";
import { checkSetupCode, forgetSetupCode, needsSetup } from "@/server/setup";
import { MAX_LOGO_BYTES, saveLogo, sniffImage } from "@/server/uploads";

export type SetupResult = { ok: boolean; message: string };
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const done: SetupResult = { ok: false, message: "Kurulum zaten tamamlanmış. Giriş sayfasına gidin." };
const codeMessage = { wrong: "Kurulum kodu hatalı.", throttled: "Çok fazla hatalı deneme. 15 dakika sonra yeniden deneyin." };

async function guard(fd: FormData): Promise<SetupResult | null> {
  if (!(await needsSetup())) return done;
  const r = await checkSetupCode(str(fd, "code"));
  return r === "ok" ? null : { ok: false, message: codeMessage[r] };
}

export async function verifyCode(fd: FormData): Promise<SetupResult> {
  return (await guard(fd)) ?? { ok: true, message: "Kod doğru." };
}

export async function sendTestSms(fd: FormData): Promise<SetupResult> {
  const blocked = await guard(fd);
  if (blocked) return blocked;
  const phone = normalizePhone(str(fd, "phone"));
  if (!phone) return { ok: false, message: "Cep telefonu geçersiz (05XX XXX XX XX)." };
  const row = await sendSms({ phone, kind: "test", body: "Kurs sitesi kurulum testi. Bu mesaj geldiyse SMS ayarları çalışıyor." });
  return row?.status === "failed"
    ? { ok: false, message: `SMS gönderilemedi: ${row.error ?? "bilinmeyen hata"}` }
    : { ok: true, message: "Test SMS'i gönderildi. Telefonunuza geldiğini kontrol edin." };
}

export async function finishSetup(fd: FormData): Promise<SetupResult> {
  const blocked = await guard(fd);
  if (blocked) return blocked;

  const orgName = Object.fromEntries(locales.map((l) => [l, str(fd, `orgName_${l}`)]).filter(([, v]) => v)) as Partial<Record<Locale, string>>;
  if (!orgName.tr) return { ok: false, message: "Kurumun Türkçe adı zorunlu." };
  const enabled = locales.filter((l) => l === "tr" || fd.get(`locale_${l}`) === "on");
  const mainSiteUrl = str(fd, "mainSiteUrl");
  if (mainSiteUrl && !/^https?:\/\//.test(mainSiteUrl)) return { ok: false, message: "Ana site adresi http(s):// ile başlamalı." };

  const username = str(fd, "username").toLocaleLowerCase("tr");
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) return { ok: false, message: "Kullanıcı adı 3-40 karakter; harf, rakam, nokta, tire." };
  const fullName = str(fd, "fullName");
  if (!fullName) return { ok: false, message: "Yöneticinin adı soyadı zorunlu." };
  const phone = normalizePhone(str(fd, "phone"));
  if (!phone) return { ok: false, message: "Yöneticinin cep telefonu geçersiz; giriş kodları bu numaraya gider." };
  const password = String(fd.get("password") ?? "");
  const problem = passwordProblem(password, String(fd.get("password2") ?? ""), username);
  if (problem) return { ok: false, message: problem };

  const logo = fd.get("logo");
  let logoBytes: Uint8Array | null = null;
  if (logo instanceof File && logo.size) {
    if (logo.size > MAX_LOGO_BYTES) return { ok: false, message: "Logo en fazla 500 KB olabilir." };
    logoBytes = new Uint8Array(await logo.arrayBuffer());
    if (!sniffImage(logoBytes)) return { ok: false, message: "Logo PNG, JPEG ya da WebP olmalı." };
  }

  const values: Record<string, unknown> = {
    orgName,
    orgShortName: str(fd, "orgShortName"),
    mainSiteUrl,
    contactPhone: str(fd, "contactPhone"),
    contactEmail: str(fd, "contactEmail"),
    locales: enabled,
    setupCompleted: true,
  };
  if (logoBytes) {
    await saveLogo(logoBytes, sniffImage(logoBytes)!);
    values.logoVersion = Date.now();
  }
  const admin = await db.transaction(async (tx) => {
    // Two browsers finishing at once must not both create an admin.
    const [{ n }] = await tx.select({ n: count() }).from(schema.users);
    if (n) return null;
    for (const [key, value] of Object.entries(values))
      await tx.insert(schema.settings).values({ key, value }).onConflictDoUpdate({ target: schema.settings.key, set: { value } });
    // Starting points staff would otherwise have to type in before the first course.
    if (!(await tx.select({ n: count() }).from(schema.categories))[0].n)
      await tx.insert(schema.categories).values(DEFAULT_CATEGORIES.map((c, i) => ({ ...c, sortOrder: i })));
    if (!(await tx.select({ n: count() }).from(schema.smsTemplates))[0].n)
      await tx.insert(schema.smsTemplates).values(Object.entries(SMS_TEMPLATE_DEFAULTS).map(([key, t]) => ({ key, ...t })));
    const [row] = await tx
      .insert(schema.users)
      .values({ username, fullName, phone, role: "admin", passwordHash: await hashPassword(password), active: true })
      .returning();
    return row;
  });
  if (!admin) return done;
  await forgetSetupCode();
  await audit(admin.id, "setup.complete", "settings", null, undefined, { ...values, admin: username });
  redirect("/login?setup=done");
}
