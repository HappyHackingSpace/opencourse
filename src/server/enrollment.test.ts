import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { migrate } from "drizzle-orm/libsql/migrator";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { tcknFromPrefix } from "@/domain/tckn";
import {
  cancelApplication,
  createApplication,
  drawLottery,
  expireInvites,
  RuleViolation,
  type ApplicationInput,
} from "./enrollment";

vi.spyOn(console, "info").mockImplementation(() => {});

let seq = 200000000;
let groupId = 0;
let courseId = 0;
let termId = 0;
let centerId = 0;

const person = (over: Partial<ApplicationInput["person"]> = {}): ApplicationInput["person"] => ({
  tckn: tcknFromPrefix(String((seq += 3))),
  firstName: "Test",
  lastName: "Kişi",
  birthDate: "1990-01-01",
  gender: "K",
  phone: "05320000000",
  ...over,
});

const input = (over: Partial<ApplicationInput> = {}): ApplicationInput => ({
  groupId,
  channel: "online",
  person: person(),
  contactPhone: "05320000000",
  phoneVerified: true,
  consents: { privacy: true, photoVideo: false, smsAnnouncements: false },
  ...over,
});

async function makeGroup(over: Partial<typeof schema.groups.$inferInsert> = {}) {
  const [g] = await db
    .insert(schema.groups)
    .values({ courseId, termId, centerId, days: [1, 3], startTime: "10:00", endTime: "12:00", capacity: 2, waitlistLimit: 2, ...over })
    .returning();
  return g.id;
}

async function errorsOf(p: Promise<unknown>) {
  try {
    await p;
    return [];
  } catch (e) {
    if (e instanceof RuleViolation) return e.errors;
    throw e;
  }
}

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  const [d] = await db.insert(schema.directorates).values({ code: "T", nameTr: "Test" }).returning();
  const [c] = await db.insert(schema.categories).values({ slug: "t", nameTr: "T" }).returning();
  const [ce] = await db.insert(schema.centers).values({ code: "C", name: "Merkez", directorateId: d.id }).returning();
  const now = Date.now();
  const [t] = await db
    .insert(schema.terms)
    .values({
      name: "Dönem",
      applyOpensAt: new Date(now - 86400_000),
      applyClosesAt: new Date(now + 86400_000),
      classesStart: "2030-01-10",
      classesEnd: "2030-05-01",
      maxCoursesPerPerson: 2,
    })
    .returning();
  const [co] = await db
    .insert(schema.courses)
    .values({ directorateId: d.id, categoryId: c.id, nameTr: "Kurs", ageMin: 18, gender: "K" })
    .returning();
  courseId = co.id;
  termId = t.id;
  centerId = ce.id;
});

beforeEach(async () => {
  groupId = await makeGroup();
});

describe("placement", () => {
  it("invites while seats last, then waitlists in order, then closes", async () => {
    const a = await createApplication(input());
    const b = await createApplication(input());
    const c = await createApplication(input());
    const d = await createApplication(input());
    expect([a.status, b.status]).toEqual(["invited", "invited"]);
    expect([c.status, c.queueNo, d.queueNo]).toEqual(["waitlist", 1, 2]);
    expect(await errorsOf(createApplication(input()))).toEqual(["full"]);
  });

  it("desk registration with a free seat is final immediately", async () => {
    const r = await createApplication(input({ channel: "desk", idSeen: true }));
    expect(r.status).toBe("enrolled");
    const en = await db.query.enrollments.findFirst({ where: eq(schema.enrollments.applicationId, r.id) });
    expect(en?.status).toBe("active");
  });

  it("desk registration requires the ID to be seen", async () => {
    expect(await errorsOf(createApplication(input({ channel: "desk", idSeen: false })))).toContain("id_not_seen");
  });

  it("cancelling a seat invites the first waitlisted person and renumbers the rest", async () => {
    const a = await createApplication(input());
    await createApplication(input());
    const c = await createApplication(input());
    const d = await createApplication(input());
    await cancelApplication(a.id, null, "test");
    const [cc, dd] = await Promise.all(
      [c.id, d.id].map((id) => db.query.applications.findFirst({ where: eq(schema.applications.id, id) })),
    );
    expect(cc?.status).toBe("invited");
    expect(dd?.queueNo).toBe(1);
  });

  it("expired invites drop out and pass the seat on", async () => {
    const a = await createApplication(input());
    await createApplication(input());
    const c = await createApplication(input());
    await db
      .update(schema.applications)
      .set({ inviteExpiresAt: new Date(Date.now() - 1000) })
      .where(eq(schema.applications.id, a.id));
    await expireInvites();
    const aa = await db.query.applications.findFirst({ where: eq(schema.applications.id, a.id) });
    const cc = await db.query.applications.findFirst({ where: eq(schema.applications.id, c.id) });
    expect(aa?.status).toBe("cancelled");
    expect(aa?.cancelReason).toBe("Kesin kayda gelmedi");
    expect(cc?.status).toBe("invited");
  });
});

describe("eligibility", () => {
  it("rejects wrong age and gender with all reasons", async () => {
    const errs = await errorsOf(createApplication(input({ person: person({ birthDate: "2015-01-01", gender: "E" }), guardian: { firstName: "V", lastName: "L", relation: "Anne", phone: "05320000001" } })));
    expect(errs).toEqual(expect.arrayContaining(["age", "gender"]));
  });

  it("requires a guardian for minors", async () => {
    expect(await errorsOf(createApplication(input({ person: person({ birthDate: "2012-01-01" }) })))).toContain("guardian_required");
  });

  it("allows one group per course", async () => {
    const p = person();
    await createApplication(input({ person: p }));
    const other = await makeGroup({ days: [5] });
    expect(await errorsOf(createApplication(input({ groupId: other, person: p })))).toContain("duplicate_course");
  });

  it("blocks overlapping times across courses and enforces the term limit", async () => {
    const p = person();
    await createApplication(input({ person: p }));
    const mk = async (days: number[]) => {
      const [c] = await db.insert(schema.courses).values({ directorateId: 1, categoryId: 1, nameTr: `K${seq}` }).returning();
      return makeGroup({ courseId: c.id, days });
    };
    expect(await errorsOf(createApplication(input({ groupId: await mk([1]), person: p })))).toContain("conflict");
    await createApplication(input({ groupId: await mk([6]), person: p }));
    expect(await errorsOf(createApplication(input({ groupId: await mk([7]), person: p })))).toContain("term_limit");
  });

  it("refuses an online application whose birth date contradicts the stored record", async () => {
    const p = person();
    await createApplication(input({ person: p }));
    const other = await makeGroup();
    await db.insert(schema.courses).values({ directorateId: 1, categoryId: 1, nameTr: "X" });
    expect(await errorsOf(createApplication(input({ groupId: other, person: { ...p, birthDate: "1991-01-01" } })))).toContain(
      "identity_mismatch",
    );
  });

  it("closed group without capacity is not available", async () => {
    const g = await makeGroup({ capacity: null });
    expect(await errorsOf(createApplication(input({ groupId: g })))).toContain("not_available");
  });
});

describe("lottery", () => {
  it("keeps applicants pending, then draws once after the window closes", async () => {
    const g = await makeGroup({ placementMethod: "lottery" });
    for (let i = 0; i < 5; i++) expect((await createApplication(input({ groupId: g }))).status).toBe("pending");
    await expect(drawLottery(g, 1)).rejects.toBeInstanceOf(RuleViolation);
    const after = new Date(Date.now() + 2 * 86400_000);
    const r = await drawLottery(g, 1, after);
    expect(r).toMatchObject({ total: 5 });
    expect(r.winners).toHaveLength(2);
    const rows = await db.query.applications.findMany({ where: eq(schema.applications.groupId, g) });
    expect(rows.filter((a) => a.status === "waitlist").map((a) => a.queueNo).sort()).toEqual([1, 2, 3]);
    await expect(drawLottery(g, 1, after)).rejects.toBeInstanceOf(RuleViolation);
  });
});

describe("registration rules", () => {
  const pdf = { name: "rapor.pdf", type: "application/pdf" as const, bytes: new TextEncoder().encode("%PDF-1.7 test") };
  const rule = (r: Partial<typeof schema.requirementRules.$inferInsert>) =>
    db.insert(schema.requirementRules).values({ kind: "health", level: "required", scope: "course", scopeId: courseId, ...r });

  afterEach(async () => {
    await db.delete(schema.applicationDocuments);
    await db.delete(schema.requirementRules);
  });

  it("blocks the application until every required item is given, then stores them", async () => {
    await rule({ kind: "health" });
    await rule({ kind: "contact", scope: "center", scopeId: centerId });
    await rule({ kind: "documents", scope: "all", scopeId: null });
    expect(await errorsOf(createApplication(input()))).toEqual(expect.arrayContaining(["health", "contact_required", "documents_required"]));

    const r = await createApplication(
      input({
        healthDeclared: true,
        healthNote: "  Astım  ",
        emergency: { name: "Ayşe Kaya", relation: "Kardeş", phone: "05321112233" },
        documents: [pdf],
      }),
    );
    const app = (await db.query.applications.findFirst({ where: eq(schema.applications.id, r.id) }))!;
    expect(app).toMatchObject({ healthDeclared: true, healthNote: "Astım", emergencyName: "Ayşe Kaya", emergencyPhone: "05321112233" });
    const [doc] = await db.select().from(schema.applicationDocuments).where(eq(schema.applicationDocuments.applicationId, r.id));
    expect(doc).toMatchObject({ name: "rapor.pdf", type: "application/pdf", size: pdf.bytes.length });
    expect(new TextDecoder().decode(doc.content)).toBe("%PDF-1.7 test");
  });

  it("lets a minor's guardian stand in for the emergency contact", async () => {
    await rule({ kind: "contact", scope: "all", scopeId: null });
    const g = await makeGroup({ ageMin: 0, ageMax: 99 });
    const child = input({
      groupId: g,
      person: person({ birthDate: "2016-01-01" }),
      guardian: { firstName: "Veli", lastName: "Kişi", relation: "Anne", phone: "05320000001" },
    });
    expect(await errorsOf(createApplication(child))).toEqual([]);
  });

  it("ignores rules for other places and stores nothing that was not asked for", async () => {
    await rule({ kind: "health", scope: "directorate", scopeId: 9999 });
    const r = await createApplication(
      input({ healthDeclared: true, healthNote: "Astım", emergency: { name: "Ali Veli", relation: "Eş", phone: "05321112233" }, documents: [pdf] }),
    );
    const app = (await db.query.applications.findFirst({ where: eq(schema.applications.id, r.id) }))!;
    expect(app).toMatchObject({ healthDeclared: false, healthNote: null, emergencyPhone: null });
    expect(await db.select().from(schema.applicationDocuments)).toEqual([]);
  });
});
