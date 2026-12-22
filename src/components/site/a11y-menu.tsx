"use client";
import { useEffect, useState } from "react";
import { Type } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useI18n } from "@/i18n/client";

type Prefs = { text: "md" | "lg" | "xl"; contrast: boolean; simple: boolean };
const KEY = "a11y";
const DEFAULTS: Prefs = { text: "md", contrast: false, simple: false };

function apply(p: Prefs) {
  const h = document.documentElement;
  h.dataset.text = p.text;
  h.classList.toggle("a11y-contrast", p.contrast);
  h.classList.toggle("a11y-simple", p.simple);
}

/** Applies saved preferences before first paint so the page does not flash. */
export function A11yBoot({ nonce }: { nonce?: string }) {
  const js = `try{var p=JSON.parse(localStorage.getItem("${KEY}")||"{}");var h=document.documentElement;if(p.text)h.dataset.text=p.text;if(p.contrast)h.classList.add("a11y-contrast");if(p.simple)h.classList.add("a11y-simple")}catch(e){}`;
  return <script nonce={nonce} dangerouslySetInnerHTML={{ __html: js }} />;
}

export function A11yMenu() {
  const { t } = useI18n();
  const [p, setP] = useState<Prefs>(DEFAULTS);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from localStorage once
      setP({ ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") });
    } catch {}
  }, []);
  const update = (next: Partial<Prefs>) => {
    const v = { ...p, ...next };
    setP(v);
    localStorage.setItem(KEY, JSON.stringify(v));
    apply(v);
  };
  const sizes: { v: Prefs["text"]; label: string; cls: string }[] = [
    { v: "md", label: t.a11y.normal, cls: "text-sm" },
    { v: "lg", label: t.a11y.large, cls: "text-base" },
    { v: "xl", label: t.a11y.xlarge, cls: "text-lg" },
  ];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="outline" size="lg" className="h-10 gap-2 rounded-full px-3" aria-label={t.a11y.button}>
            <Type aria-hidden />
            <span className="hidden font-semibold sm:inline">Aa</span>
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-72 p-4">
        <p className="mb-3 font-heading text-base font-semibold">{t.a11y.title}</p>
        <p className="mb-2 text-sm text-muted-foreground">{t.a11y.textSize}</p>
        <div className="mb-4 grid grid-cols-3 gap-1.5" role="radiogroup" aria-label={t.a11y.textSize}>
          {sizes.map((s) => (
            <button
              key={s.v}
              role="radio"
              aria-checked={p.text === s.v}
              onClick={() => update({ text: s.v })}
              className={`rounded-lg border px-2 py-2 ${s.cls} font-medium transition-colors aria-checked:border-primary aria-checked:bg-accent aria-checked:text-accent-foreground hover:bg-muted`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3 py-2">
          <Label htmlFor="a11y-contrast" className="text-sm">{t.a11y.contrast}</Label>
          <Switch id="a11y-contrast" checked={p.contrast} onCheckedChange={(v) => update({ contrast: v })} />
        </div>
        <div className="flex items-start justify-between gap-3 py-2">
          <Label htmlFor="a11y-simple" className="flex flex-col items-start gap-0.5 text-sm">
            {t.a11y.simple}
            <span className="text-xs font-normal text-muted-foreground">{t.a11y.simpleHint}</span>
          </Label>
          <Switch id="a11y-simple" checked={p.simple} onCheckedChange={(v) => update({ simple: v })} />
        </div>
        <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => update(DEFAULTS)}>
          {t.a11y.reset}
        </Button>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
