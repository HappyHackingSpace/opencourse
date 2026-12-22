import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { migrate } from "drizzle-orm/libsql/migrator";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { sendOtp, verifyOtp } from "./otp";
import { showCodesOnScreen } from "./sms";

vi.spyOn(console, "info").mockImplementation(() => {});

let n = 0;
const phone = () => `0533${String(++n).padStart(7, "0")}`;

async function codeFor(p: string) {
  vi.stubEnv("SMS_SHOW_CODES", "true");
  const r = await sendOtp(p, "apply");
  vi.unstubAllEnvs();
  if (!r.ok || !r.devCode) throw new Error("no code");
  return r.devCode;
}
const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
});
afterEach(() => vi.unstubAllEnvs());

describe("otp", () => {
  it("keeps codes off the screen unless explicitly enabled", async () => {
    expect(showCodesOnScreen()).toBe(false);
    const r = await sendOtp(phone(), "apply");
    expect(r).toEqual({ ok: true, devCode: undefined });
  });

  it("is single use", async () => {
    const p = phone();
    const code = await codeFor(p);
    expect(await verifyOtp(p, "apply", code)).toEqual({ ok: true });
    expect((await verifyOtp(p, "apply", code)).ok).toBe(false);
  });

  it("locks after five wrong attempts, even for the right code", async () => {
    const p = phone();
    const code = await codeFor(p);
    for (let i = 0; i < 5; i++) expect(await verifyOtp(p, "apply", wrong(code))).toEqual({ ok: false, error: "invalid" });
    expect(await verifyOtp(p, "apply", code)).toEqual({ ok: false, error: "too_many" });
  });

  it("counts parallel guesses atomically", async () => {
    const p = phone();
    const code = await codeFor(p);
    const results = await Promise.all(Array.from({ length: 25 }, () => verifyOtp(p, "apply", wrong(code))));
    expect(results.filter((r) => !r.ok && r.error === "invalid")).toHaveLength(5);
    const [row] = await db.select().from(schema.otpCodes).where(eq(schema.otpCodes.phone, p));
    expect(row.attempts).toBe(5);
  });

  it("never stores the code in the SMS log", async () => {
    const p = phone();
    const code = await codeFor(p);
    const [msg] = await db.select().from(schema.smsMessages).where(eq(schema.smsMessages.phone, p));
    expect(msg.body).not.toContain(code);
    expect(msg.body).toContain("••••••");
  });
});
