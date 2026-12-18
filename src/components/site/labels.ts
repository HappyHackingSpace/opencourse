import type { Dictionary } from "@/i18n/dictionaries/tr";
import type { GroupState } from "@/server/enrollment";
import { ageRangeLabel } from "@/domain/age";
import { formatDays, formatTimeRange } from "@/domain/format";
import type { Locale } from "@/i18n/config";
import { fmt } from "@/i18n/fmt";
import { GROUP_TONE } from "@/components/status-badge";

export const stateLabel = (t: Dictionary, s: GroupState) => t.course.status[s];
export const stateTone = (s: GroupState) => GROUP_TONE[s];

/** "18+ Kadın", "7-14 yaş", "Her yaş" in the chosen language. */
export function audienceLabel(t: Dictionary, min: number | null, max: number | null, gender: "K" | "E" | "mixed") {
  const range = ageRangeLabel(min, max);
  const age = range ? fmt(t.course.ageYears, { range }) : t.course.allAges;
  return gender === "mixed" ? age : `${age}, ${t.course.gender[gender]}`;
}

export function scheduleLabel(
  t: Dictionary,
  locale: Locale,
  g: { days: number[]; start: string | null; end: string | null; daysNote: string | null },
) {
  const days = formatDays(g.days, locale);
  const time = formatTimeRange(g.start, g.end);
  if (!days && !time) return g.daysNote ?? t.course.daysNoteUnknown;
  return [days, time].filter(Boolean).join(", ");
}

export function dateLabel(locale: Locale, d: Date | string) {
  const date = typeof d === "string" ? new Date(`${d}T12:00:00+03:00`) : d;
  // Intl has no Kurdish data in most runtimes; numeric dates read the same in every language.
  return date.toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Istanbul" });
}
