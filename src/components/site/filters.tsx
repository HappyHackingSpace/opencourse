"use client";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { SlidersHorizontal } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

export type FilterValues = {
  q?: string;
  age?: string;
  directorate: string[];
  center?: string;
  category?: string;
  gender?: string;
  dayparts: string[];
  openOnly: boolean;
  view?: string;
};

type Opts = {
  directorates: { code: string; short: string }[];
  centers: { code: string; name: string }[];
};

const box = "size-5 shrink-0 rounded-[5px] accent-[var(--vine)]";

function FilterForm({ v, opts, id, auto }: { v: FilterValues; opts: Opts; id: string; auto: boolean }) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);

  // Desktop filters apply as you change them; the mobile sheet waits for the explicit button.
  const submit = () => {
    if (!auto || !ref.current) return;
    const fd = new FormData(ref.current);
    const qs = new URLSearchParams();
    for (const [k, val] of fd.entries()) if (String(val)) qs.append(k, String(val));
    router.replace(`/${locale}/courses?${qs.toString()}`, { scroll: false });
  };

  return (
    <form ref={ref} action={`/${locale}/courses`} onChange={submit} className="space-y-7" aria-label={t.filters.title}>
      {v.category && <input type="hidden" name="category" value={v.category} />}
      {v.view && <input type="hidden" name="view" value={v.view} />}
      <div className="space-y-2">
        <label htmlFor={`${id}-q`} className="block text-sm font-semibold">{t.filters.query}</label>
        <input
          id={`${id}-q`}
          name="q"
          type="search"
          defaultValue={v.q}
          className="h-11 w-full rounded-lg border border-input bg-card px-3 outline-none focus:border-ring focus:ring-3 focus:ring-ring/30"
        />
      </div>
      <div className="space-y-2">
        <label htmlFor={`${id}-age`} className="block text-sm font-semibold">{t.filters.age}</label>
        <input
          id={`${id}-age`}
          name="age"
          type="number"
          inputMode="numeric"
          min={1}
          max={99}
          defaultValue={v.age}
          className="h-11 w-28 rounded-lg border border-input bg-card px-3 outline-none focus:border-ring focus:ring-3 focus:ring-ring/30"
        />
      </div>
      <fieldset className="space-y-1">
        <legend className="mb-2 text-sm font-semibold">{t.filters.directorate}</legend>
        {opts.directorates.map((d) => (
          <label key={d.code} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md">
            <input type="checkbox" name="directorate" value={d.code} defaultChecked={v.directorate.includes(d.code)} className={box} />
            {d.short}
          </label>
        ))}
      </fieldset>
      <div className="space-y-2">
        <label htmlFor={`${id}-center`} className="block text-sm font-semibold">{t.filters.center}</label>
        <select
          id={`${id}-center`}
          name="center"
          defaultValue={v.center ?? ""}
          className="h-11 w-full rounded-lg border border-input bg-card px-3 outline-none focus:border-ring focus:ring-3 focus:ring-ring/30"
        >
          <option value="">{t.filters.allCenters}</option>
          {opts.centers.map((c) => (
            <option key={c.code} value={c.code}>{c.name}</option>
          ))}
        </select>
      </div>
      <fieldset className="space-y-1">
        <legend className="mb-2 text-sm font-semibold">{t.filters.gender}</legend>
        {([["", t.filters.genderAny], ["K", t.course.gender.K], ["E", t.course.gender.E]] as const).map(([val, label]) => (
          <label key={val} className="flex min-h-11 cursor-pointer items-center gap-3">
            <input type="radio" name="gender" value={val} defaultChecked={(v.gender ?? "") === val} className={box} />
            {label}
          </label>
        ))}
      </fieldset>
      <fieldset className="space-y-1">
        <legend className="mb-2 text-sm font-semibold">{t.filters.dayTime}</legend>
        {(["weekday_morning", "weekday_afternoon", "weekend"] as const).map((p) => (
          <label key={p} className="flex min-h-11 cursor-pointer items-center gap-3">
            <input type="checkbox" name="daypart" value={p} defaultChecked={v.dayparts.includes(p)} className={box} />
            {t.filters[p]}
          </label>
        ))}
      </fieldset>
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-2xl bg-card shadow-soft ring-1 ring-border/60 px-3">
        <span className="font-medium">{t.filters.openOnly}</span>
        <input type="checkbox" name="open" value="1" defaultChecked={v.openOnly} className="peer sr-only" />
        <span
          aria-hidden
          className="relative h-6 w-11 shrink-0 rounded-full bg-input transition-colors peer-checked:bg-vine peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5"
        />
      </label>
      <div className="flex gap-2">
        {!auto && (
          <Button type="submit" size="lg" className="rounded-full h-11 flex-1">
            {t.filters.show}
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="lg"
          className="rounded-full h-11"
          onClick={() => router.replace(`/${locale}/kurslar${v.view ? `?view=${v.view}` : ""}`)}
        >
          {t.filters.clear}
        </Button>
      </div>
    </form>
  );
}

export function Filters({ v, opts, activeCount }: { v: FilterValues; opts: Opts; activeCount: number }) {
  const { t } = useI18n();
  return (
    <>
      <aside className="hidden lg:block">
        <FilterForm v={v} opts={opts} id="f-desk" auto />
      </aside>
      <div className="lg:hidden">
        <Sheet>
          <SheetTrigger
            render={
              <Button variant="outline" size="lg" className="rounded-full h-11 gap-2">
                <SlidersHorizontal className="size-4" aria-hidden />
                {t.filters.title}
                {activeCount > 0 && (
                  <span className="grid size-5 place-items-center rounded-full bg-vine text-xs text-white">{activeCount}</span>
                )}
              </Button>
            }
          />
          <SheetContent side="left" className="w-[88vw] overflow-y-auto p-5">
            <SheetHeader className="p-0">
              <SheetTitle className="font-heading text-lg">{t.filters.title}</SheetTitle>
            </SheetHeader>
            <FilterForm v={v} opts={opts} id="f-mob" auto={false} />
          </SheetContent>
        </Sheet>
      </div>
    </>
  );
}
