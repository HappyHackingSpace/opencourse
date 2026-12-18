import { describe, expect, it } from "vitest";
import { localText, resolveRequirements, type Rule, type RuleContext } from "./requirements";

const ctx: RuleContext = { directorateId: 1, categoryId: 10, centerId: 100, courseId: 1000 };
const rule = (r: Partial<Rule>): Rule => ({
  kind: "health", level: "required", scope: "all", scopeId: null, textTr: null, textKmr: null, textZza: null, ...r,
});

describe("resolveRequirements", () => {
  it("is off when no rule matches", () => {
    const r = resolveRequirements([rule({ scope: "directorate", scopeId: 2 })], ctx);
    expect(r.health.level).toBe("off");
    expect(r.contact.level).toBe("off");
    expect(r.documents.level).toBe("off");
  });

  it("matches each scope on its own id", () => {
    for (const [scope, scopeId] of [["directorate", 1], ["category", 10], ["center", 100], ["course", 1000]] as const)
      expect(resolveRequirements([rule({ scope, scopeId, kind: "contact" })], ctx).contact.level).toBe("required");
  });

  it("never matches a centre rule for a group without a centre", () => {
    expect(resolveRequirements([rule({ scope: "center", scopeId: 100 })], { ...ctx, centerId: null }).health.level).toBe("off");
  });

  it("keeps the strictest level whatever the order", () => {
    const rules = [rule({ level: "required", scope: "directorate", scopeId: 1 }), rule({ level: "optional", scope: "course", scopeId: 1000 })];
    expect(resolveRequirements(rules, ctx).health.level).toBe("required");
    expect(resolveRequirements(rules.reverse(), ctx).health.level).toBe("required");
  });

  it("takes the text from the most specific rule that has one", () => {
    const rules = [
      rule({ scope: "course", scopeId: 1000, textTr: "course" }),
      rule({ scope: "all", textTr: "all" }),
      rule({ scope: "center", scopeId: 100, textTr: "  " }),
    ];
    expect(resolveRequirements(rules, ctx).health.text?.tr).toBe("course");
  });

  it("falls back to Turkish when a translation is missing", () => {
    const r = resolveRequirements([rule({ textTr: "tr", textKmr: "kmr" })], ctx);
    expect(localText(r.health.text, "kmr")).toBe("kmr");
    expect(localText(r.health.text, "zza")).toBe("tr");
  });
});
