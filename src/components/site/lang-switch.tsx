"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { localeLabels } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";

/** TR | KU | ZZ, as on the main site. Keeps the current page and remembers the choice in a cookie. */
export function LangSwitch({ className }: { className?: string }) {
  const { locale, t, locales } = useI18n();
  const path = usePathname();
  const qs = useSearchParams().toString();
  const rest = path.replace(/^\/[^/]+/, "");
  if (locales.length < 2) return null;
  return (
    <nav aria-label={t.lang.label} className={cn("flex items-center rounded-full border bg-card p-0.5", className)}>
      {locales.map((l) => (
        <Link
          key={l}
          href={`/${l}${rest}${qs ? `?${qs}` : ""}`}
          hrefLang={localeLabels[l].htmlLang}
          lang={localeLabels[l].htmlLang}
          title={localeLabels[l].name}
          aria-current={l === locale ? "true" : undefined}
          onClick={() => {
            document.cookie = `lang=${l};path=/;max-age=31536000;samesite=lax`;
          }}
          className="rounded-full px-2.5 py-1.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground aria-[current]:bg-basalt aria-[current]:text-white"
        >
          {localeLabels[l].short}
          <span className="sr-only"> {localeLabels[l].name}</span>
        </Link>
      ))}
    </nav>
  );
}
