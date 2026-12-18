import "server-only";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { sendTemplated, showCodesOnScreen } from "./sms";

type Purpose = (typeof schema.otpCodes.$inferSelect)["purpose"];

const TTL_MS = 3 * 60_000;
const MAX_ATTEMPTS = 5;
const MAX_SENDS_PER_10_MIN = 3;
// Caps SMS cost abuse from one address cycling through many phone numbers.
const MAX_SENDS_PER_IP_HOUR = 15;

// The secret makes a leaked otp_codes table useless for brute-forcing the 6-digit codes offline.
// Production refuses to start without it (instrumentation-node.ts).
const hash = (phone: string, code: string) =>
  createHash("sha256").update(`${phone}:${code}:${process.env.SESSION_SECRET || "dev-only"}`).digest("hex");

export type OtpSendResult = { ok: true; devCode?: string } | { ok: false; error: "rate_limited" };

export async function sendOtp(phone: string, purpose: Purpose, ip?: string | null): Promise<OtpSendResult> {
  const recent = await db
    .select({ id: schema.otpCodes.id })
    .from(schema.otpCodes)
    .where(and(eq(schema.otpCodes.phone, phone), gte(schema.otpCodes.createdAt, new Date(Date.now() - 10 * 60_000))));
  if (recent.length >= MAX_SENDS_PER_10_MIN) return { ok: false, error: "rate_limited" };
  if (ip) {
    const fromIp = await db
      .select({ id: schema.otpCodes.id })
      .from(schema.otpCodes)
      .where(and(eq(schema.otpCodes.ip, ip), gte(schema.otpCodes.createdAt, new Date(Date.now() - 3600_000))));
    if (fromIp.length >= MAX_SENDS_PER_IP_HOUR) return { ok: false, error: "rate_limited" };
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.insert(schema.otpCodes).values({
    phone,
    purpose,
    codeHash: hash(phone, code),
    expiresAt: new Date(Date.now() + TTL_MS),
    ip: ip ?? null,
  });
  await sendTemplated("otp", { kod: code }, { phone, kind: "otp", redact: [code] });
  return { ok: true, devCode: showCodesOnScreen() ? code : undefined };
}

export type OtpVerifyResult = { ok: true } | { ok: false; error: "invalid" | "expired" | "too_many" };

export async function verifyOtp(phone: string, purpose: Purpose, code: string): Promise<OtpVerifyResult> {
  const row = await db.query.otpCodes.findFirst({
    where: and(eq(schema.otpCodes.phone, phone), eq(schema.otpCodes.purpose, purpose), isNull(schema.otpCodes.consumedAt)),
    orderBy: desc(schema.otpCodes.id),
  });
  if (!row) return { ok: false, error: "invalid" };
  if (row.expiresAt < new Date()) return { ok: false, error: "expired" };
  // Count the attempt before comparing, in one conditional UPDATE, so parallel guesses cannot
  // all read the same counter and slip past the limit.
  const [counted] = await db
    .update(schema.otpCodes)
    .set({ attempts: sql`${schema.otpCodes.attempts} + 1` })
    .where(and(eq(schema.otpCodes.id, row.id), lt(schema.otpCodes.attempts, MAX_ATTEMPTS), isNull(schema.otpCodes.consumedAt)))
    .returning({ id: schema.otpCodes.id });
  if (!counted) return { ok: false, error: "too_many" };
  const a = Buffer.from(row.codeHash);
  const b = Buffer.from(hash(phone, code.replace(/\D/g, "")));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false, error: "invalid" };
  // Conditional consume: of two concurrent correct submissions only one wins.
  const [consumed] = await db
    .update(schema.otpCodes)
    .set({ consumedAt: new Date() })
    .where(and(eq(schema.otpCodes.id, row.id), isNull(schema.otpCodes.consumedAt)))
    .returning({ id: schema.otpCodes.id });
  return consumed ? { ok: true } : { ok: false, error: "invalid" };
}
