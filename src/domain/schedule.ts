export type Slot = { days: number[]; start: string | null; end: string | null };

const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

/** True when two weekly slots share a day and their time ranges overlap. Unknown times never conflict. */
export function slotsOverlap(a: Slot, b: Slot): boolean {
  if (!a.start || !a.end || !b.start || !b.end) return false;
  if (!a.days.some((d) => b.days.includes(d))) return false;
  return toMin(a.start) < toMin(b.end) && toMin(b.start) < toMin(a.end);
}

export type DayPart = "weekday_morning" | "weekday_afternoon" | "weekend";

/** Buckets a group into the filter chips shown on the course list. */
export function dayParts(slot: Slot): DayPart[] {
  const parts = new Set<DayPart>();
  if (slot.days.some((d) => d >= 6)) parts.add("weekend");
  if (slot.days.some((d) => d <= 5) && slot.start) {
    parts.add(toMin(slot.start) < 12 * 60 ? "weekday_morning" : "weekday_afternoon");
  }
  return [...parts];
}

export function isWeekdaysAll(days: number[]) {
  return days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d));
}
