"use server";
import { and, eq, gte } from "drizzle-orm";
import { db, schema } from "@/db";
import { audit, hashPassword, passwordProblem, requireStaff, revokeOtherStaffSessions, verifyPassword } from "@/server/auth";
import { fail, ok, type ActionResult } from "@/server/panel/result";

const MAX_WRONG = 5;
const WINDOW_MS = 15 * 60_000;

export async function changeOwnPassword(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const me = await requireStaff();
  // A stolen open session must not be able to guess the current password without limit.
  const wrong = await db
    .select({ id: schema.auditLog.id })
    .from(schema.auditLog)
    .where(
      and(
        eq(schema.auditLog.action, "user.password_change_failed"),
        eq(schema.auditLog.entityId, String(me.id)),
        gte(schema.auditLog.createdAt, new Date(Date.now() - WINDOW_MS)),
      ),
    );
  if (wrong.length >= MAX_WRONG) return fail("Çok fazla hatalı deneme. 15 dakika sonra yeniden deneyin.");

  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("password") ?? "");
  if (!(await verifyPassword(current, me.passwordHash))) {
    await audit(me.id, "user.password_change_failed", "user", me.id);
    return fail("Mevcut parola hatalı.");
  }
  const problem = passwordProblem(next, String(fd.get("password2") ?? ""), me.username);
  if (problem) return fail(problem);
  if (next === current) return fail("Yeni parola mevcut paroladan farklı olmalı.");

  await db.update(schema.users).set({ passwordHash: await hashPassword(next) }).where(eq(schema.users.id, me.id));
  await revokeOtherStaffSessions(me.id);
  await audit(me.id, "user.password_change", "user", me.id);
  return ok("Parolanız değiştirildi. Diğer cihazlardaki oturumlarınız kapatıldı.");
}
