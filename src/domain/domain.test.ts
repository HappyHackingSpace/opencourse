import { describe, expect, it } from "vitest";
import { isValidTckn, tcknFromPrefix } from "./tckn";
import { ageOn } from "./age";
import { slotsOverlap, dayParts } from "./schedule";
import { countSms, renderTemplate } from "./sms-text";
import { normalizePhone, toIntlPhone } from "./phone";
import { formatDays } from "./format";

describe("tckn", () => {
  it("accepts a known valid number", () => expect(isValidTckn("10000000146")).toBe(true));
  it("rejects bad checksum, leading zero and wrong length", () => {
    expect(isValidTckn("10000000147")).toBe(false);
    expect(isValidTckn("01234567890")).toBe(false);
    expect(isValidTckn("1234")).toBe(false);
  });
  it("generates valid numbers from a prefix", () => {
    for (const p of ["123456789", "987654321", "100000001"]) expect(isValidTckn(tcknFromPrefix(p))).toBe(true);
  });
});

describe("age", () => {
  it("counts full years on the reference date", () => {
    expect(ageOn("2010-01-15", "2027-01-14")).toBe(16);
    expect(ageOn("2010-01-15", "2027-01-15")).toBe(17);
  });
});

describe("schedule", () => {
  const a = { days: [1, 2], start: "09:00", end: "11:30" };
  it("detects overlap on a shared day", () => expect(slotsOverlap(a, { days: [2], start: "11:00", end: "12:00" })).toBe(true));
  it("touching ranges do not overlap", () => expect(slotsOverlap(a, { days: [1], start: "11:30", end: "12:00" })).toBe(false));
  it("different days do not overlap", () => expect(slotsOverlap(a, { days: [3], start: "09:00", end: "11:00" })).toBe(false));
  it("unknown times never conflict", () => expect(slotsOverlap(a, { days: [1], start: null, end: null })).toBe(false));
  it("buckets day parts", () => {
    expect(dayParts(a)).toEqual(["weekday_morning"]);
    expect(dayParts({ days: [6, 7], start: "10:00", end: "12:00" })).toEqual(["weekend"]);
  });
});

describe("sms", () => {
  it("counts plain text as one gsm7 segment", () => expect(countSms("Merhaba")).toMatchObject({ segments: 1, encoding: "gsm7" }));
  it("counts Turkish letters as two units", () => expect(countSms("ş").chars).toBe(2));
  it("splits long messages", () => expect(countSms("a".repeat(161)).segments).toBe(2));
  it("falls back to ucs2 for other scripts", () => expect(countSms("Ꭰ").encoding).toBe("ucs2"));
  it("renders variables and keeps unknown ones", () =>
    expect(renderTemplate("{ad} {kurs} {x}", { ad: "Ayşe", kurs: "Gitar" })).toBe("Ayşe Gitar {x}"));
});

describe("phone", () => {
  it("normalizes formats", () => {
    expect(normalizePhone("0532 123 45 67")).toBe("05321234567");
    expect(normalizePhone("+90 532 123 4567")).toBe("05321234567");
    expect(normalizePhone("5321234567")).toBe("05321234567");
    expect(normalizePhone("0412 123 45 67")).toBeNull();
  });
});

describe("format", () => {
  it("collapses weekdays", () => expect(formatDays([1, 2, 3, 4, 5], "tr")).toBe("Hafta içi"));
  it("lists days in order", () => expect(formatDays([5, 4], "tr")).toBe("Perşembe, Cuma"));
});

describe("TT Mesaj formats", () => {
  it("prefixes 90 for TT Mesaj", () => expect(toIntlPhone("05321234567")).toBe("905321234567"));
});
