"use server";
import { redirect } from "next/navigation";
import { and, eq, gte, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import {
  audit,
  clientIp,
  completeStaffLogin,
  pendingStaff2fa,
  staffLogout,
  startStaff2fa,
  verifyPassword,
} from "@/server/auth";
import { sendOtp, verifyOtp } from "@/server/otp";
import { maskPhone } from "@/domain/phone";

export type LoginState = {
  step: "password" | "code";
  error?: string;
  phoneHint?: string;
  devCode?: string;
};

const GENERIC = "Kullanıcı adı ya da parola hatalı.";
const THROTTLED = "Çok fazla hatalı deneme. 15 dakika sonra yeniden deneyin.";
const WINDOW_MS = 15 * 60_000;
const MAX_FAILS_PER_ACCOUNT = 10;
const MAX_FAILS_PER_IP = 30;

/** Failed logins are already in the audit log; counting them there needs no extra table. */
async function recentFailures(where: ReturnType<typeof eq>) {
  const rows = await db
    .select({ id: schema.auditLog.id })
    .from(schema.auditLog)
    .where(and(inArray(schema.auditLog.action, ["login_failed", "login_2fa_failed"]), gte(schema.auditLog.createdAt, new Date(Date.now() - WINDOW_MS)), where));
  return rows.length;
}

export async function passwordStep(_: LoginState, form: FormData): Promise<LoginState> {
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!username || !password) return { step: "password", error: "Kullanıcı adı ve parola gerekli." };
  const user = await db.query.users.findFirst({ where: eq(schema.users.username, username) });
  const ip = await clientIp();
  if (
    (await recentFailures(eq(schema.auditLog.entityId, user ? String(user.id) : username))) >= MAX_FAILS_PER_ACCOUNT ||
    (ip && (await recentFailures(eq(schema.auditLog.ip, ip))) >= MAX_FAILS_PER_IP)
  )
    return { step: "password", error: THROTTLED };
  // Hash even for unknown users so response time does not reveal which usernames exist.
  const ok = user ? await verifyPassword(password, user.passwordHash) : await verifyPassword(password, "scrypt$00$00");
  if (!user || !ok || !user.active) {
    await audit(user?.id ?? null, "login_failed", "user", user?.id ?? username);
    return { step: "password", error: GENERIC };
  }
  // The SMS code is the second factor: an account without a phone cannot log in at all.
  if (!user.phone) {
    await audit(user.id, "login_failed", "user", user.id, undefined, { reason: "no_phone" });
    return { step: "password", error: "Hesabınızda cep telefonu tanımlı değil. Bilgi İşlem Müdürlüğü ile görüşün." };
  }
  const sent = await sendOtp(user.phone, "staff_login", ip);
  if (!sent.ok) return { step: "password", error: "Çok fazla kod istendi. Birkaç dakika sonra yeniden deneyin." };
  await startStaff2fa(user.id);
  return { step: "code", phoneHint: maskPhone(user.phone), devCode: sent.devCode };
}

export async function codeStep(prev: LoginState, form: FormData): Promise<LoginState> {
  const pending = await pendingStaff2fa();
  if (!pending?.userId) return { step: "password", error: "Oturum süresi doldu. Yeniden giriş yapın." };
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, pending.userId) });
  if (!user?.phone) return { step: "password", error: GENERIC };
  const code = String(form.get("code") ?? "");
  const r = await verifyOtp(user.phone, "staff_login", code);
  if (!r.ok) {
    await audit(user.id, "login_2fa_failed", "user", user.id);
    const msg =
      r.error === "expired" ? "Kodun süresi doldu. Yeniden giriş yapın." : r.error === "too_many" ? "Çok fazla hatalı deneme. Yeniden giriş yapın." : "Kod hatalı.";
    return { ...prev, step: r.error === "invalid" ? "code" : "password", error: msg };
  }
  await completeStaffLogin(user.id);
  await audit(user.id, "login", "user", user.id);
  redirect(user.role === "instructor" ? "/dashboard/attendance" : "/dashboard");
}

export async function cancelLogin() {
  await staffLogout();
  redirect("/login");
}

export async function loginAction(prev: LoginState, form: FormData): Promise<LoginState> {
  return form.get("step") === "code" ? codeStep(prev, form) : passwordStep(prev, form);
}
