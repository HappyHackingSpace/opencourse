"use client";
import { createContext, useContext } from "react";
import type { Locale } from "./config";
import type { Dictionary } from "./dictionaries/tr";

const Ctx = createContext<{ locale: Locale; t: Dictionary; locales: readonly Locale[] } | null>(null);

export function I18nProvider({ locale, t, locales, children }: { locale: Locale; t: Dictionary; locales: readonly Locale[]; children: React.ReactNode }) {
  return <Ctx.Provider value={{ locale, t, locales }}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n outside I18nProvider");
  return v;
}

export { fmt } from "./fmt";
