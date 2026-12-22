import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { db } from "./db";
import { expireInvites } from "./server/enrollment";
import { dispatchScheduled, isMockSms } from "./server/sms";
import { purgeExpired } from "./server/housekeeping";

// Fail fast on configuration that would quietly weaken security or break logins in production.
if (process.env.NODE_ENV === "production") {
  if ((process.env.SESSION_SECRET ?? "").length < 32)
    throw new Error("SESSION_SECRET must be set to a random string of at least 32 characters (openssl rand -hex 32).");
  // TT Mesaj rejects every message without an approved sender, which would lock everyone out.
  if (!isMockSms() && !process.env.TTMESAJ_ORIGINATOR?.trim())
    throw new Error("TTMESAJ_ORIGINATOR must be set to the sender name TT Mesaj approved for your account.");
  if (isMockSms())
    console.warn("[config] SMS_PROVIDER is not ttmesaj: no SMS will be sent." + (process.env.SMS_SHOW_CODES === "true" ? " OTP codes are shown on screen; use this only for a demo." : ""));
}

if (process.env.RUN_MIGRATIONS !== "false") await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });

if (process.env.DISABLE_TICKER !== "true") {
  const tick = async () => {
    try {
      await expireInvites();
      await dispatchScheduled();
      await purgeExpired();
    } catch (e) {
      console.error("[ticker]", (e as Error).message);
    }
  };
  setInterval(tick, 60_000).unref();
}
