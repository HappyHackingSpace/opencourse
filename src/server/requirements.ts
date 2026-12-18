import "server-only";
import { db, schema, type Tx } from "@/db";
import { localText, resolveRequirements, type PublicRequirements, type Requirements, type Rule } from "@/domain/requirements";
import type { Locale } from "@/i18n/config";

type GroupLike = { centerId: number | null };
type CourseLike = { id: number; directorateId: number; categoryId: number };

export const loadRules = (q: Tx | typeof db = db): Promise<Rule[]> => q.select().from(schema.requirementRules);

export const resolveFor = (rules: Rule[], g: GroupLike, c: CourseLike) =>
  resolveRequirements(rules, { directorateId: c.directorateId, categoryId: c.categoryId, centerId: g.centerId, courseId: c.id });

export async function requirementsFor(g: GroupLike, c: CourseLike, q: Tx | typeof db = db): Promise<Requirements> {
  return resolveFor(await loadRules(q), g, c);
}

export const toPublicRequirements = (r: Requirements, locale: Locale): PublicRequirements => ({
  health: { level: r.health.level, text: localText(r.health.text, locale) },
  contact: { level: r.contact.level },
  documents: { level: r.documents.level, text: localText(r.documents.text, locale) },
});
