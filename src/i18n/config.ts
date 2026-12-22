export const locales = ["tr", "kmr", "zza"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "tr";

export const isLocale = (v: string | undefined | null): v is Locale => !!v && (locales as readonly string[]).includes(v);

/** Native names for the language switcher. Kurmancî and Zazakî are both shown under "KU" as in the main site. */
export const localeLabels: Record<Locale, { short: string; name: string; htmlLang: string }> = {
  tr: { short: "TR", name: "Türkçe", htmlLang: "tr" },
  kmr: { short: "KU", name: "Kurmancî", htmlLang: "kmr" },
  zza: { short: "ZZ", name: "Zazakî", htmlLang: "zza" },
};

/** ISO weekday (1 = Monday) to name. */
export const dayNames: Record<Locale, string[]> = {
  tr: ["", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"],
  kmr: ["", "Duşem", "Sêşem", "Çarşem", "Pêncşem", "În", "Şemî", "Yekşem"],
  zza: ["", "Dışeme", "Sêşeme", "Çarşeme", "Phoşeme", "Êne", "Şeme", "Kırê"],
};

export const dayShort: Record<Locale, string[]> = {
  tr: ["", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"],
  kmr: ["", "Duş", "Sêş", "Çar", "Pên", "În", "Şem", "Yek"],
  zza: ["", "Dış", "Sêş", "Çar", "Pho", "Êne", "Şem", "Kır"],
};

/**
 * Picks the localized value of a `<base>Tr / <base>Kmr / <base>Zza` triple, falling back to Turkish
 * when the Kurdish text has not been entered yet.
 */
export function pick<T extends Record<string, unknown>>(row: T, base: string, locale: Locale): string {
  const suffix = locale === "tr" ? "Tr" : locale === "kmr" ? "Kmr" : "Zza";
  const v = row[`${base}${suffix}`];
  return (typeof v === "string" && v.trim() ? v : (row[`${base}Tr`] as string | null)) ?? "";
}
