import "server-only";
import type { StaffUser } from "@/server/auth";
import { getSettings } from "@/lib/site";
import { ageRangeLabel } from "@/domain/age";
import { listTerms, scopedGroups, scheduleText } from "./scope";
import { loadRules, resolveFor, toPublicRequirements } from "@/server/requirements";
import type { PublicRequirements } from "@/domain/requirements";

export type DeskGroup = {
  id: number;
  label: string;
  schedule: string;
  state: "open" | "waitlist" | "closed" | "soon";
  seats: number;
  capacity: number;
  waitlist: number;
  lottery: boolean;
  req: PublicRequirements;
  education: string | null;
  age: string | null;
  gender: "K" | "E" | "mixed";
  term: string;
};

/** Groups the desk can register into: configured groups of active terms in the user's scope. */
export async function deskOptions(user: StaffUser) {
  const terms = (await listTerms()).filter((t) => t.active);
  const rows = (await Promise.all(terms.map((t) => scopedGroups(user, t.id)))).flat();
  const rules = await loadRules();
  const groups: DeskGroup[] = rows
    .filter((r) => r.state !== "soon")
    .map((r) => ({
      id: r.g.id,
      label: r.label,
      schedule: scheduleText(r.g),
      state: r.state,
      seats: r.counts.seats,
      capacity: r.g.capacity ?? 0,
      waitlist: r.counts.waitlist,
      lottery: r.g.placementMethod === "lottery" && !r.g.lotteryDrawnAt,
      req: toPublicRequirements(resolveFor(rules, r.g, r.c), "tr"),
      education: r.c.educationReq,
      age: ageRangeLabel(r.g.ageMin ?? r.c.ageMin, r.g.ageMax ?? r.c.ageMax),
      gender: r.g.gender ?? r.c.gender,
      term: r.t.name,
    }));
  const { neighborhoods } = await getSettings();
  return { groups, neighborhoods };
}
