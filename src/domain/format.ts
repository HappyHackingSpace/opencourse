import { dayNames, dayShort, type Locale } from "@/i18n/config";

const weekdayWord: Record<Locale, string> = { tr: "Hafta içi", kmr: "Rojên hefteyê", zza: "Hefte miyan" };

export function formatDays(days: number[], locale: Locale, short = false): string {
  if (!days?.length) return "";
  const sorted = [...days].sort();
  if (sorted.length === 5 && sorted.join() === "1,2,3,4,5") return weekdayWord[locale];
  const names = short ? dayShort[locale] : dayNames[locale];
  return sorted.map((d) => names[d]).join(", ");
}

export function formatTimeRange(start: string | null, end: string | null): string {
  if (!start) return "";
  return end ? `${start.replace(":", ".")}-${end.replace(":", ".")}` : start.replace(":", ".");
}
