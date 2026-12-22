import "server-only";
import { lt } from "drizzle-orm";
import { db, schema } from "@/db";

/**
 * Drops expired sessions and old OTP rows (phone numbers and IPs we no longer need).
 * OTP rows are kept for a day because the send limits look back up to an hour.
 */
export async function purgeExpired(now = new Date()) {
  await db.delete(schema.sessions).where(lt(schema.sessions.expiresAt, now));
  await db.delete(schema.otpCodes).where(lt(schema.otpCodes.createdAt, new Date(now.getTime() - 24 * 3600_000)));
}
