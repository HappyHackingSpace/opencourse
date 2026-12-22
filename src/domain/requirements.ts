import type { RequirementKind, RequirementLevel, RuleScope } from "@/db/schema";

export type Rule = {
  kind: RequirementKind;
  level: RequirementLevel;
  scope: RuleScope;
  scopeId: number | null;
  textTr: string | null;
  textKmr: string | null;
  textZza: string | null;
};

export type RuleContext = { directorateId: number; categoryId: number; centerId: number | null; courseId: number };

export type LocalText = { tr: string; kmr: string | null; zza: string | null };
export type Requirement = { level: RequirementLevel | "off"; text: LocalText | null };
export type Requirements = Record<RequirementKind, Requirement>;

/** What the applicant sees: levels plus texts already in their language. */
export type PublicRequirements = {
  health: { level: Requirement["level"]; text: string | null };
  contact: { level: Requirement["level"] };
  documents: { level: Requirement["level"]; text: string | null };
};

export const REQUIREMENT_KINDS: RequirementKind[] = ["health", "contact", "documents"];

// A rule on a single course says more about that course than one on its whole directorate, so
// its text wins when several rules carry one.
const SPECIFICITY: Record<RuleScope, number> = { all: 0, directorate: 1, category: 2, center: 3, course: 4 };
const STRENGTH = { off: 0, optional: 1, required: 2 } as const;

export function ruleMatches(r: Rule, c: RuleContext): boolean {
  switch (r.scope) {
    case "all":
      return true;
    case "directorate":
      return r.scopeId === c.directorateId;
    case "category":
      return r.scopeId === c.categoryId;
    case "center":
      return c.centerId != null && r.scopeId === c.centerId;
    case "course":
      return r.scopeId === c.courseId;
  }
}

/**
 * The strictest matching rule decides the level, so a directorate cannot be loosened by a rule on
 * one of its centres by mistake. The declaration or instruction text comes from the most specific
 * matching rule that has one.
 */
export function resolveRequirements(rules: Rule[], c: RuleContext): Requirements {
  const out = Object.fromEntries(REQUIREMENT_KINDS.map((k) => [k, { level: "off", text: null }])) as Requirements;
  const textFrom = new Map<RequirementKind, number>();
  for (const r of rules) {
    if (!ruleMatches(r, c)) continue;
    const cur = out[r.kind];
    if (STRENGTH[r.level] > STRENGTH[cur.level]) cur.level = r.level;
    const tr = r.textTr?.trim();
    if (tr && SPECIFICITY[r.scope] >= (textFrom.get(r.kind) ?? -1)) {
      cur.text = { tr, kmr: r.textKmr?.trim() || null, zza: r.textZza?.trim() || null };
      textFrom.set(r.kind, SPECIFICITY[r.scope]);
    }
  }
  return out;
}

export const localText = (t: LocalText | null, locale: "tr" | "kmr" | "zza") => (t ? (t[locale] ?? t.tr) : null);
