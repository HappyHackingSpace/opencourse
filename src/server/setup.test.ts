import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { migrate } from "drizzle-orm/libsql/migrator";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { checkSetupCode, ensureSetupCode, forgetSetupCode } from "./setup";

vi.spyOn(console, "log").mockImplementation(() => {});

const storedCode = async () =>
  (await db.query.settings.findFirst({ where: eq(schema.settings.key, "setupCode") }))?.value as string | undefined;

beforeAll(() => migrate(db, { migrationsFolder: "./drizzle" }));
beforeEach(async () => {
  await db.delete(schema.auditLog).where(eq(schema.auditLog.action, "setup.code_failed"));
  await forgetSetupCode();
});

describe("setup code", () => {
  it("is generated once and accepted with any spacing or case", async () => {
    await ensureSetupCode();
    const code = await storedCode();
    await ensureSetupCode();
    expect(await storedCode()).toBe(code);
    expect(code).toMatch(/^[A-Z2-9]{8}$/);
    expect(await checkSetupCode(`${code!.slice(0, 4).toLowerCase()}-${code!.slice(4)}`)).toBe("ok");
  });

  it("rejects wrong and empty codes, and stops guessing after ten misses", async () => {
    await ensureSetupCode();
    expect(await checkSetupCode("")).toBe("wrong");
    for (let i = 0; i < 9; i++) expect(await checkSetupCode("AAAA-AAAA")).toBe("wrong");
    expect(await checkSetupCode((await storedCode())!)).toBe("throttled");
  });

  it("accepts nothing once setup has forgotten the code", async () => {
    expect(await checkSetupCode("")).toBe("wrong");
  });
});
