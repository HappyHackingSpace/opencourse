import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Role } from "@/db/schema";

export { hashPassword, passwordProblem, verifyPassword } from "./password";

const STAFF_COOKIE = "bk_staff";
const CITIZEN_COOKIE = "bk_citizen";
const sha = (t: string) => createHash("sha256").update(t).digest("hex");
const secure = process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "true";

type Kind = (typeof schema.sessions.$inferSelect)["kind"];

async function createSession(kind: Kind, cookie: string, data: { userId?: number; phone?: string }, ttlMs: number) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + ttlMs);
  await db.insert(schema.sessions).values({ id: sha(token), kind, userId: data.userId, phone: data.phone, expiresAt });
  (await cookies()).set(cookie, token, { httpOnly: true, sameSite: "lax", secure, path: "/", expires: expiresAt });
}

async function readSession(cookie: string, kind: Kind) {
  const token = (await cookies()).get(cookie)?.value;
  if (!token) return null;
  const s = await db.query.sessions.findFirst({
    where: and(eq(schema.sessions.id, sha(token)), eq(schema.sessions.kind, kind), gt(schema.sessions.expiresAt, new Date())),
  });
  return s ?? null;
}

async function destroySession(cookie: string) {
  const jar = await cookies();
  const token = jar.get(cookie)?.value;
  if (token) await db.delete(schema.sessions).where(eq(schema.sessions.id, sha(token)));
  jar.delete(cookie);
}

// ---- Staff ---------------------------------------------------------------------------------

export type StaffUser = typeof schema.users.$inferSelect & { directorate: typeof schema.directorates.$inferSelect | null };

/** Step one of panel login: password ok, waiting for the SMS code. */
export const startStaff2fa = (userId: number) => createSession("staff_2fa", STAFF_COOKIE, { userId }, 10 * 60_000);
export const pendingStaff2fa = () => readSession(STAFF_COOKIE, "staff_2fa");

export async function completeStaffLogin(userId: number) {
  await destroySession(STAFF_COOKIE);
  await createSession("staff", STAFF_COOKIE, { userId }, 12 * 3600_000);
  await db.update(schema.users).set({ lastLoginAt: new Date() }).where(eq(schema.users.id, userId));
}

export const staffLogout = () => destroySession(STAFF_COOKIE);

/** Signs the user out everywhere except this browser, e.g. after they change their password. */
export async function revokeOtherStaffSessions(userId: number) {
  const token = (await cookies()).get(STAFF_COOKIE)?.value;
  await db
    .delete(schema.sessions)
    .where(and(eq(schema.sessions.userId, userId), token ? ne(schema.sessions.id, sha(token)) : undefined));
}

export async function getStaff(): Promise<StaffUser | null> {
  const s = await readSession(STAFF_COOKIE, "staff");
  if (!s?.userId) return null;
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, s.userId) });
  if (!user || !user.active) return null;
  const directorate = user.directorateId
    ? ((await db.query.directorates.findFirst({ where: eq(schema.directorates.id, user.directorateId) })) ?? null)
    : null;
  return { ...user, directorate };
}

/** Use at the top of every panel page and action. Redirects to login, or 403s on a wrong role. */
export async function requireStaff(roles?: Role[]): Promise<StaffUser> {
  const u = await getStaff();
  if (!u) redirect("/login");
  if (roles && !roles.includes(u.role)) redirect("/dashboard?access=denied");
  return u;
}

/**
 * Directorate scope enforced on the server: admin and executive see everything,
 * everyone else only their own directorate. Returns null for "all".
 */
export function scopeOf(u: StaffUser): number | null {
  if (u.role === "admin" || u.role === "executive") return null;
  return u.directorateId ?? -1;
}

export function assertScope(u: StaffUser, directorateId: number) {
  const s = scopeOf(u);
  if (s !== null && s !== directorateId) throw new Error("Bu kayıt sizin müdürlüğünüze ait değil.");
}

// ---- Citizen (TC + SMS code, no account) -------------------------------------------------------

export const startCitizenSession = (phone: string) =>
  createSession("citizen", CITIZEN_COOKIE, { phone }, 30 * 60_000);
export async function getCitizenPhone(): Promise<string | null> {
  return (await readSession(CITIZEN_COOKIE, "citizen"))?.phone ?? null;
}
export const citizenLogout = () => destroySession(CITIZEN_COOKIE);

/**
 * The visitor's address as seen by our own reverse proxy. Each proxy appends to X-Forwarded-For,
 * so the entry TRUST_PROXY_HOPS from the right is the one our proxy wrote; anything to its left
 * came from the client and can be forged. With TRUST_PROXY_HOPS=0 the header is ignored.
 */
export async function clientIp(): Promise<string | null> {
  const hops = Math.max(0, Number(process.env.TRUST_PROXY_HOPS ?? 1) || 0);
  if (!hops) return null;
  const chain = ((await headers()).get("x-forwarded-for") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  return chain.length >= hops ? chain[chain.length - hops] : null;
}

export async function audit(
  userId: number | null,
  action: string,
  entity: string,
  entityId: string | number | null,
  oldValue?: unknown,
  newValue?: unknown,
) {
  await db.insert(schema.auditLog).values({
    userId,
    action,
    entity,
    entityId: entityId == null ? null : String(entityId),
    oldValue: oldValue === undefined ? null : JSON.stringify(oldValue),
    newValue: newValue === undefined ? null : JSON.stringify(newValue),
    ip: await clientIp().catch(() => null),
  });
}
