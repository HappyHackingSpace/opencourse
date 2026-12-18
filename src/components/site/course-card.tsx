import Link from "next/link";
import { MapPin, Clock, Users } from "lucide-react";
import type { CourseCard as Card } from "@/server/catalog";
import type { Dictionary } from "@/i18n/dictionaries/tr";
import type { Locale } from "@/i18n/config";
import { StatusPill } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CategoryIcon } from "./icons";
import { audienceLabel, scheduleLabel, stateLabel, stateTone } from "./labels";
import { formatDays, formatTimeRange } from "@/domain/format";
import { fmt } from "@/i18n/fmt";

/** Course card as in the mockup: who, where, when, and whether there is room, before anyone clicks. */
export function CourseCard({ card, t, locale, layout = "grid" }: { card: Card; t: Dictionary; locale: Locale; layout?: "grid" | "list" }) {
  const first = card.groups.find((g) => g.state === card.state) ?? card.groups[0];
  const multi = card.groups.length > 1;
  const href = `/${locale}/courses/${card.courseId}${card.center ? `?center=${card.center.code}` : ""}`;
  // With several groups the person picks one in the detail table; with one we can go straight to the form.
  const applyHref = multi ? `${href}#gruplar` : `/${locale}/apply/${first.id}`;
  const instructors = [...new Set(card.groups.flatMap((g) => g.instructors))];
  const sameDays = card.groups.every((g) => g.days.join() === first.days.join());
  const times = [...new Set(card.groups.map((g) => formatTimeRange(g.start, g.end)).filter(Boolean))];
  const schedule =
    multi && sameDays && times.length > 1
      ? [formatDays(first.days, locale), times.join(" / ")].filter(Boolean).join(", ")
      : scheduleLabel(t, locale, first) + (multi ? ` ${fmt(t.course.moreGroups, { n: card.groups.length - 1 })}` : "");

  const cta =
    card.state === "open" || card.state === "waitlist" ? (
      <Link
        href={applyHref}
        className={cn(
          buttonVariants({ size: "lg", variant: card.state === "open" ? "default" : "outline" }),
          "h-11 w-full rounded-full text-[0.95rem]",
          card.state === "waitlist" && "border-status-wait/50 bg-status-wait-wash text-status-wait hover:bg-status-wait-wash/70",
        )}
      >
        {card.state === "open" ? t.course.apply : t.course.joinWaitlist}
      </Link>
    ) : (
      <span
        aria-disabled="true"
        className={cn(buttonVariants({ size: "lg", variant: "outline" }), "h-11 w-full cursor-not-allowed rounded-full text-[0.95rem] text-muted-foreground")}
      >
        {card.state === "soon" ? t.course.soonBtn : t.course.closedBtn}
      </span>
    );

  return (
    <article
      className={cn(
        "lift group relative flex rounded-2xl bg-card shadow-soft ring-1 ring-border/60 hover:ring-foreground/20 focus-within:ring-foreground/30",
        layout === "grid" ? "flex-col p-5" : "flex-col gap-4 p-5 sm:flex-row sm:items-center",
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2.5 text-sm text-muted-foreground">
          <span
            className="grid size-10 shrink-0 place-items-center rounded-xl text-white shadow-[inset_0_-2px_0_rgb(0_0_0/0.12)]"
            style={{ background: card.theme.color }}
          >
            <CategoryIcon name={card.theme.icon} className="size-5" />
          </span>
          <span className="font-medium text-foreground/80">{card.category.name}</span>
          <span aria-hidden className="text-border">/</span>
          <span>{card.directorate.short}</span>
        </p>
        <h3 className="mt-3 font-heading text-xl leading-snug font-bold tracking-tight">
          <Link href={href} className="outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50">
            {card.name}
          </Link>
        </h3>
        <dl className="mt-3 space-y-1.5 text-[0.95rem]">
          <div className="flex gap-2">
            <dt className="sr-only">{t.course.center}</dt>
            <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <dd className={card.center ? "" : "text-muted-foreground"}>{card.center?.name ?? t.course.centerUnknown}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="sr-only">{t.course.time}</dt>
            <Clock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <dd>
              {schedule}
            </dd>
          </div>
          {instructors.length > 0 && (
            <div className="flex gap-2">
              <dt className="sr-only">{t.course.instructor}</dt>
              <Users className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <dd>
                {t.course.instructor}: {instructors.join(", ")}
              </dd>
            </div>
          )}
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">
            {audienceLabel(t, card.ageMin, card.ageMax, card.gender)}
          </span>
          <StatusPill tone={stateTone(card.state)}>{stateLabel(t, card.state)}</StatusPill>
        </div>
      </div>
      <div className={cn("relative z-10", layout === "grid" ? "mt-5" : "sm:w-48")}>{cta}</div>
    </article>
  );
}
