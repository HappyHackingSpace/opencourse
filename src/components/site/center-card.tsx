import Link from "next/link";
import { Clock, Map, MapPin, Phone } from "lucide-react";
import type { Dictionary } from "@/i18n/dictionaries/tr";
import type { Locale } from "@/i18n/config";
import { fmt } from "@/i18n/fmt";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CategoryIcon } from "./icons";

type Center = {
  code: string;
  name: string;
  address: string | null;
  phone: string | null;
  openHours: string | null;
  lat: number | null;
  lng: number | null;
  openCourses: number;
  services: string[] | null;
  directorateShort?: string | null;
  theme: { color: string; icon: string };
};

export function CenterCard({ c, t, locale }: { c: Center; t: Dictionary; locale: Locale }) {
  const btn = cn(buttonVariants({ variant: "outline", size: "lg" }), "rounded-full h-11 gap-2");
  return (
    <article className="lift flex flex-col rounded-2xl bg-card p-5 shadow-soft ring-1 ring-border/60">
      <div className="flex items-center gap-2.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl text-white" style={{ background: c.theme.color }}>
          <CategoryIcon name={c.theme.icon} className="size-5" />
        </span>
        {c.directorateShort && <p className="text-sm text-muted-foreground">{c.directorateShort}</p>}
      </div>
      <h2 className="mt-3 font-heading text-xl font-bold">
        <Link href={`/${locale}/centers/${c.code.toLowerCase()}`} className="hover:underline">{c.name}</Link>
      </h2>
      <dl className="mt-3 flex-1 space-y-1.5 text-[0.95rem]">
        <div className="flex gap-2">
          <dt className="sr-only">{t.course.center}</dt>
          <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <dd className={c.address ? "" : "text-muted-foreground"}>{c.address ?? t.centers.addressPending}</dd>
        </div>
        {c.openHours && (
          <div className="flex gap-2">
            <dt className="sr-only">{t.centers.openHours}</dt>
            <Clock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <dd>{c.openHours}</dd>
          </div>
        )}
      </dl>
      <p className="mt-4">
        <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", c.openCourses ? "bg-status-open-wash text-status-open" : "bg-muted text-muted-foreground")}>
          {c.openCourses ? fmt(t.centers.activeCourses, { n: c.openCourses }) : t.centers.noActive}
        </span>
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={`/${locale}/courses?center=${c.code}`} className={cn(buttonVariants({ size: "lg" }), "rounded-full h-11")}>
          {t.centers.seeCourses}
        </Link>
        {c.phone && (
          <a href={`tel:${c.phone}`} className={btn}>
            <Phone className="size-4" aria-hidden /> {t.course.call}
          </a>
        )}
        {c.lat != null && c.lng != null && (
          <a href={`https://www.openstreetmap.org/?mlat=${c.lat}&mlon=${c.lng}#map=17/${c.lat}/${c.lng}`} target="_blank" rel="noreferrer" className={btn}>
            <Map className="size-4" aria-hidden /> {t.course.map}
          </a>
        )}
      </div>
    </article>
  );
}
