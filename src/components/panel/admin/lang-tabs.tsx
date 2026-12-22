"use client";
import { useState } from "react";
import { cn } from "@/lib/utils";

const LANGS = [
  { k: "Tr", label: "Türkçe", required: true },
  { k: "Kmr", label: "Kurmancî" },
  { k: "Zza", label: "Zazakî" },
] as const;

/**
 * Edits one localized text in three languages. All inputs stay mounted (only hidden) so every
 * language is submitted with the form. Empty Kurdish fields fall back to Turkish on the site.
 */
export function LangFields({
  base,
  label,
  values,
  multiline,
  rows = 4,
  optional,
}: {
  base: string;
  label: string;
  values: Partial<Record<"Tr" | "Kmr" | "Zza", string | null>>;
  multiline?: boolean;
  rows?: number;
  /** Turkish is required unless the whole text is optional. */
  optional?: boolean;
}) {
  const [tab, setTab] = useState<"Tr" | "Kmr" | "Zza">("Tr");
  const cls =
    "w-full rounded-lg border border-input bg-card px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">{label}</span>
        <div role="tablist" aria-label={`${label} dili`} className="flex rounded-lg bg-muted p-0.5">
          {LANGS.map((l) => (
            <button
              key={l.k}
              type="button"
              role="tab"
              aria-selected={tab === l.k}
              onClick={() => setTab(l.k)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground",
                tab === l.k && "bg-card text-foreground shadow-sm",
              )}
            >
              {l.label}
              {!("required" in l) && !values[l.k] && <span className="ml-1 text-muted-foreground/60">(boş)</span>}
            </button>
          ))}
        </div>
      </div>
      {LANGS.map((l) =>
        multiline ? (
          <textarea
            key={l.k}
            name={`${base}${l.k}`}
            defaultValue={values[l.k] ?? ""}
            rows={rows}
            hidden={tab !== l.k}
            required={"required" in l && !optional}
            aria-label={`${label} (${l.label})`}
            lang={l.k === "Tr" ? "tr" : l.k.toLowerCase()}
            className={cn(cls, "py-2")}
          />
        ) : (
          <input
            key={l.k}
            name={`${base}${l.k}`}
            defaultValue={values[l.k] ?? ""}
            hidden={tab !== l.k}
            required={"required" in l && !optional}
            aria-label={`${label} (${l.label})`}
            lang={l.k === "Tr" ? "tr" : l.k.toLowerCase()}
            className={cn(cls, "h-9")}
          />
        ),
      )}
      {tab !== "Tr" && <p className="text-xs text-muted-foreground">Boş bırakılırsa sitede Türkçe metin gösterilir.</p>}
    </div>
  );
}
