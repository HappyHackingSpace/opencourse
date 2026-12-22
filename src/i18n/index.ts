import "server-only";
import { notFound } from "next/navigation";
import { getSettings, orgNameIn } from "@/lib/site";
import { isLocale, type Locale } from "./config";
import { tr, type Dictionary } from "./dictionaries/tr";
import { kmr } from "./dictionaries/kmr";
import { zza } from "./dictionaries/zza";
import { INFO, type InfoPage, type InfoSlug } from "@/content/info";

const dictionaries: Record<Locale, Dictionary> = { tr, kmr, zza };

function fill<T>(v: T, org: string): T {
  if (typeof v === "string") return v.replaceAll("{org}", org) as T;
  if (Array.isArray(v)) return v.map((x) => fill(x, org)) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x, org)])) as T;
  return v;
}

const filled = new Map<string, Dictionary>();

/** The dictionary with the organisation's name and headline from settings filled in. */
export async function getDictionary(locale: Locale): Promise<Dictionary> {
  const s = await getSettings();
  const org = orgNameIn(s, locale);
  const hero = s.heroTitle[locale]?.trim() ?? "";
  const key = `${locale}\u0000${org}\u0000${hero}`;
  let t = filled.get(key);
  if (!t) {
    const base = fill(dictionaries[locale], org);
    t = hero ? { ...base, home: { ...base.home, heroTitle: hero } } : base;
    if (filled.size > 50) filled.clear();
    filled.set(key, t);
  }
  return t;
}

/** An information page with the organisation's name filled in. */
export async function getInfo(locale: Locale, slug: InfoSlug): Promise<InfoPage> {
  return fill(INFO[locale][slug], orgNameIn(await getSettings(), locale));
}

/** Resolves the `[locale]` route param, 404ing on unknown languages. */
export async function resolveLocale(params: Promise<{ locale: string }>): Promise<{ locale: Locale; t: Dictionary }> {
  const { locale } = await params;
  if (!isLocale(locale) || !(await getSettings()).locales.includes(locale)) notFound();
  return { locale, t: await getDictionary(locale) };
}

export type { Dictionary, Locale };
