import "server-only";
import { randomInt, timingSafeEqual } from "node:crypto";
import { and, count, eq, gte } from "drizzle-orm";
import { cache } from "react";
import { db, schema } from "@/db";
import { getSettings } from "@/lib/site";

/** A fresh install: setup never finished and nobody can log in yet. Existing installs are never sent here. */
export const needsSetup = cache(async () => {
  if ((await getSettings()).setupCompleted) return false;
  const [{ n }] = await db.select({ n: count() }).from(schema.users);
  return n === 0;
});

const CODE_KEY = "setupCode";
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * Whoever reaches a fresh install first must not be able to claim it, so setup asks for a code that
 * only someone with access to the server logs (or its env) can know. SETUP_CODE pins it for
 * automated deploys; otherwise one is generated once and printed on every visit to /setup.
 */
export async function ensureSetupCode(): Promise<void> {
  if (process.env.SETUP_CODE) return;
  const row = await db.query.settings.findFirst({ where: eq(schema.settings.key, CODE_KEY) });
  let code = typeof row?.value === "string" ? row.value : "";
  if (!code) {
    code = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
    await db.insert(schema.settings).values({ key: CODE_KEY, value: code }).onConflictDoNothing();
  }
  console.log(`[setup] Setup code: ${code.slice(0, 4)}-${code.slice(4)} (enter it at /setup)`);
}

const MAX_WRONG = 10;
const WINDOW_MS = 15 * 60_000;
const normalize = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, "");

export async function checkSetupCode(input: string): Promise<"ok" | "wrong" | "throttled"> {
  const wrong = await db
    .select({ id: schema.auditLog.id })
    .from(schema.auditLog)
    .where(and(eq(schema.auditLog.action, "setup.code_failed"), gte(schema.auditLog.createdAt, new Date(Date.now() - WINDOW_MS))));
  if (wrong.length >= MAX_WRONG) return "throttled";
  const row = await db.query.settings.findFirst({ where: eq(schema.settings.key, CODE_KEY) });
  const expected = normalize(process.env.SETUP_CODE || (typeof row?.value === "string" ? row.value : ""));
  const given = normalize(input);
  const ok =
    expected.length >= 8 && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) await db.insert(schema.auditLog).values({ action: "setup.code_failed", entity: "setup" });
  return ok ? "ok" : "wrong";
}

export const forgetSetupCode = () => db.delete(schema.settings).where(eq(schema.settings.key, CODE_KEY));
