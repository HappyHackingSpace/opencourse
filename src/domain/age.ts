/** Age in full years on a given ISO date (YYYY-MM-DD). */
export function ageOn(birthDate: string, onDate: string): number {
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [y, m, d] = onDate.split("-").map(Number);
  let age = y - by;
  if (m < bm || (m === bm && d < bd)) age--;
  return age;
}

export function todayIso(now = new Date()): string {
  // Turkey has no DST and is fixed at UTC+3.
  return new Date(now.getTime() + 3 * 3600_000).toISOString().slice(0, 10);
}

export function isMinor(birthDate: string, now = new Date()): boolean {
  return ageOn(birthDate, todayIso(now)) < 18;
}

export function ageRangeLabel(min: number | null, max: number | null): string | null {
  if (min == null && max == null) return null;
  if (min != null && max != null) return `${min}-${max}`;
  if (min != null) return `${min}+`;
  return `≤${max}`;
}
