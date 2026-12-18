import "server-only";
import { and, eq, isNull, lte, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { toIntlPhone } from "@/domain/phone";
import { countSms, renderTemplate } from "@/domain/sms-text";

export const SMS_TEMPLATE_DEFAULTS: Record<string, { name: string; body: string }> = {
  otp: {
    name: "Telefon doğrulama",
    body: "Kurs başvuru kodunuz: {kod}. Kod 3 dakika geçerlidir, kimseyle paylaşmayın.",
  },
  application_received: {
    name: "Başvuru alındı",
    body: "{ad}, {kurs} {gun} {saat} başvurunuz alındı. No: {no}. Durum: {durum}.",
  },
  invite: {
    name: "Kesin kayıt daveti",
    body: "{kurs} için yeriniz ayrıldı. {son_tarih} tarihine kadar kimliğinizle {merkez} merkezine gelin.",
  },
  waitlist_call: {
    name: "Yedekten çağrı",
    body: "{kurs} grubunda yer açıldı. {son_tarih} {son_saat} kadar merkeze gelmezseniz yer sıradakine geçer.",
  },
  enrolled: {
    name: "Kesin kayıt tamamlandı",
    body: "{ad}, {kurs} kesin kaydınız yapıldı. İlk ders: {gun} {saat}, {merkez}.",
  },
  lesson_change: {
    name: "Ders değişikliği",
    body: "{tarih} tarihli {kurs} dersi {degisiklik}. Bilgi: {merkez_tel}",
  },
  absence_warning: {
    name: "Devamsızlık uyarısı",
    body: "{ad}, {kurs} kursunda {n} derse katılmadınız. Sınır {sinir} ders.",
  },
  course_end: {
    name: "Kurs sonu",
    body: "{kurs} kursunu tamamladınız. Belge: {belge_link} Görüşünüz: {anket_link}",
  },
  cancelled: {
    name: "Başvuru iptali",
    body: "{ad}, {kurs} başvurunuz (No: {no}) iptal edildi.",
  },
};

export async function getTemplate(key: string, directorateId?: number | null): Promise<string> {
  const rows = await db
    .select()
    .from(schema.smsTemplates)
    .where(
      and(
        eq(schema.smsTemplates.key, key),
        directorateId
          ? or(eq(schema.smsTemplates.directorateId, directorateId), isNull(schema.smsTemplates.directorateId))
          : isNull(schema.smsTemplates.directorateId),
      ),
    );
  const own = rows.find((r) => r.directorateId === directorateId);
  return (own ?? rows[0])?.body ?? SMS_TEMPLATE_DEFAULTS[key]?.body ?? "";
}

// ---------------------------------------------------------------------------------------------
// Providers

type SendResult = { ref: string; status: "sent" | "delivered" };

interface SmsProvider {
  send(phone: string, body: string, kind: "otp" | "bulk" | "transactional" | "test"): Promise<SendResult>;
}

class MockProvider implements SmsProvider {
  async send(phone: string, body: string, kind: SmsInput["kind"]): Promise<SendResult> {
    // Codes reach the log only when the operator explicitly opted into showing them.
    console.info(`[sms:mock] -> ${phone}: ${kind === "otp" && !showCodesOnScreen() ? "[doğrulama kodu]" : body}`);
    return { ref: `mock-${Date.now().toString(36)}`, status: "delivered" };
  }
}

/**
 * TT Mesaj REST API (https://www.ttmesaj.com/tr/api-baslangic-metotlari). The bearer token lives
 * for 86.400 s and is refreshed an hour early. Errors come back as HTTP 200 with a code in `sonuc`,
 * so success is only `*OK*<id>`.
 */
const TTMESAJ_API = "https://restapi.ttmesaj.com";

class TtMesajProvider implements SmsProvider {
  private token: { value: string; expiresAt: number } | null = null;

  private async getToken(): Promise<string> {
    if (this.token && this.token.expiresAt - 3600_000 > Date.now()) return this.token.value;
    const res = await fetch(`${TTMESAJ_API}/api/Login/TokenJson`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // TT Mesaj issues a separate API (token) user; the SMS account user goes in each send.
      body: JSON.stringify({
        userName: process.env.TTMESAJ_TOKEN_USERNAME || process.env.TTMESAJ_USERNAME,
        password: process.env.TTMESAJ_TOKEN_PASSWORD || process.env.TTMESAJ_PASSWORD,
      }),
    });
    if (!res.ok) throw new Error(`TT Mesaj token: HTTP ${res.status}`);
    const json = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!json.access_token) throw new Error("TT Mesaj token yanıtında access_token yok");
    this.token = { value: json.access_token, expiresAt: Date.now() + (json.expires_in ?? 86400) * 1000 };
    return this.token.value;
  }

  private request(phone: string, body: string): { path: string; payload: object } {
    // The account has no OTP service, so login codes go through SendSingle like every other message.
    // Municipal notices are informational, not commercial, so they skip the IYS consent check.
    return {
      path: "/api/SendSms/SendSingle",
      payload: {
        username: process.env.TTMESAJ_USERNAME,
        password: process.env.TTMESAJ_PASSWORD,
        numbers: toIntlPhone(phone),
        message: body,
        origin: process.env.TTMESAJ_ORIGINATOR ?? "",
        sd: "0",
        ed: "",
        isNotification: true,
        recipentType: "",
        brandCode: "",
      },
    };
  }

  async send(phone: string, body: string): Promise<SendResult> {
    const { path, payload } = this.request(phone, body);
    const post = async () =>
      fetch(`${TTMESAJ_API}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${await this.getToken()}` },
        body: JSON.stringify(payload),
      });
    let res = await post();
    if (res.status === 401) {
      this.token = null;
      res = await post();
    }
    if (!res.ok) throw new Error(`TT Mesaj gönderim: HTTP ${res.status}`);
    const json = (await res.json().catch(() => ({}))) as { sonuc?: string; message?: string };
    const result = String(json.sonuc ?? "");
    if (!result.startsWith("*OK*")) throw new Error(`TT Mesaj gönderim hatası: ${result || json.message || "boş yanıt"}`);
    return { ref: result.slice(4, 124), status: "sent" };
  }
}

const g = globalThis as unknown as { __sms?: SmsProvider };
function provider(): SmsProvider {
  if (!g.__sms) g.__sms = process.env.SMS_PROVIDER === "ttmesaj" ? new TtMesajProvider() : new MockProvider();
  return g.__sms;
}

export const isMockSms = () => process.env.SMS_PROVIDER !== "ttmesaj";
/** Demo convenience: show OTP codes on screen while SMS is mocked. Off unless explicitly enabled; never with a real provider. */
export const showCodesOnScreen = () => isMockSms() && process.env.SMS_SHOW_CODES === "true";

// ---------------------------------------------------------------------------------------------

export type SmsInput = {
  phone: string;
  body: string;
  kind: "otp" | "transactional" | "bulk" | "test";
  templateKey?: string;
  personId?: number | null;
  applicationId?: number | null;
  directorateId?: number | null;
  senderUserId?: number | null;
  batchId?: number | null;
  scheduledAt?: Date | null;
  /** Secrets (OTP codes) to mask in the stored copy; the provider still gets the full text. */
  redact?: string[];
};

export async function sendSms(input: SmsInput) {
  const { chars, segments } = countSms(input.body);
  const [row] = await db
    .insert(schema.smsMessages)
    .values({
      batchId: input.batchId ?? null,
      kind: input.kind,
      templateKey: input.templateKey,
      directorateId: input.directorateId ?? null,
      personId: input.personId ?? null,
      applicationId: input.applicationId ?? null,
      phone: input.phone,
      body: (input.redact ?? []).reduce((b, secret) => b.split(secret).join("•".repeat(secret.length)), input.body),
      chars,
      segments,
      senderUserId: input.senderUserId ?? null,
      scheduledAt: input.scheduledAt ?? null,
      status: "queued",
    })
    .returning();
  // Scheduled messages are re-read from the table, so a redacted body must be sent now.
  if (input.scheduledAt && input.scheduledAt > new Date() && !input.redact?.length) return row;
  return deliver(row.id, input.phone, input.body, input.kind);
}

async function deliver(id: number, phone: string, body: string, kind: SmsInput["kind"]) {
  try {
    const r = await provider().send(phone, body, kind);
    const [row] = await db
      .update(schema.smsMessages)
      .set({ status: r.status, providerRef: r.ref, sentAt: new Date() })
      .where(eq(schema.smsMessages.id, id))
      .returning();
    return row;
  } catch (e) {
    const [row] = await db
      .update(schema.smsMessages)
      .set({ status: "failed", error: (e as Error).message })
      .where(eq(schema.smsMessages.id, id))
      .returning();
    console.error("[sms] gönderim hatası", (e as Error).message);
    return row;
  }
}

export async function sendTemplated(
  key: string,
  vars: Record<string, string | number | null | undefined>,
  input: Omit<SmsInput, "body" | "kind" | "templateKey"> & { kind?: SmsInput["kind"] },
) {
  const body = renderTemplate(await getTemplate(key, input.directorateId), vars);
  return sendSms({ ...input, body, kind: input.kind ?? "transactional", templateKey: key });
}

/** Sends messages whose scheduled time has come. Called by the background ticker. */
export async function dispatchScheduled(now = new Date()) {
  const due = await db
    .select()
    .from(schema.smsMessages)
    .where(and(eq(schema.smsMessages.status, "queued"), lte(schema.smsMessages.scheduledAt, now)));
  for (const m of due) {
    const batch = m.batchId
      ? await db.query.smsBatches.findFirst({ where: eq(schema.smsBatches.id, m.batchId) })
      : null;
    if (batch && batch.status !== "scheduled" && batch.status !== "sent") continue;
    await deliver(m.id, m.phone, m.body, m.kind);
  }
  return due.length;
}
