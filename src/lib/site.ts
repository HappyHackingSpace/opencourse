import "server-only";
import { cache } from "react";
import { db, schema } from "@/db";
import { locales as allLocales, type Locale } from "@/i18n/config";

type Localized = Partial<Record<Locale, string>>;

export const getSettings = cache(async () => {
  const rows = await db.select().from(schema.settings);
  const m = Object.fromEntries(rows.map((r) => [r.key, r.value])) as Record<string, unknown>;
  return {
    neighborhoods: (m.neighborhoods as string[]) ?? [],
    bulkSmsApprovalThreshold: Number(m.bulkSmsApprovalThreshold ?? 100),
    defaultConfirmHours: Number(m.defaultConfirmHours ?? 48),
    defaultMaxCoursesPerPerson: Number(m.defaultMaxCoursesPerPerson ?? 2),
    retentionYears: Number(m.retentionYears ?? 2),
    mainSiteUrl: String(m.mainSiteUrl ?? ""),
    contactPhone: String(m.contactPhone ?? ""),
    contactEmail: String(m.contactEmail ?? ""),
    /** Full name per language, e.g. "Örnek Belediyesi". */
    orgName: (m.orgName as Localized) ?? {},
    /** Short name for the panel and reports, e.g. "Örnek". */
    orgShortName: String(m.orgShortName ?? ""),
    /** Optional home page headline per language; place names take case endings a template cannot produce. */
    heroTitle: (m.heroTitle as Localized) ?? {},
    /** Bumped on every upload so browsers fetch the new logo; 0 means none uploaded. */
    logoVersion: Number(m.logoVersion ?? 0),
    setupCompleted: m.setupCompleted === true,
    /** Languages the public site offers; Turkish is always on. */
    locales: allLocales.filter((l) => l === "tr" || !Array.isArray(m.locales) || (m.locales as string[]).includes(l)),
  };
});
export type Settings = Awaited<ReturnType<typeof getSettings>>;

export const orgNameIn = (s: Settings, locale: Locale) => s.orgName[locale]?.trim() || s.orgName.tr?.trim() || "opencourse";
export const shortName = (s: Settings) => s.orgShortName.trim() || s.orgName.tr?.trim() || "opencourse";
export const logoSrc = (s: Settings) => (s.logoVersion ? `/api/logo?v=${s.logoVersion}` : "/logo-placeholder.svg");
