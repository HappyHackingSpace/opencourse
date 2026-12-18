import { cn } from "@/lib/utils";

export function Stat({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: "default" | "vine" | "wait" | "grape";
}) {
  return (
    <div
      className={cn(
        "rounded-2xl bg-card shadow-soft ring-1 ring-border/60 px-4 py-3.5",
        tone === "vine" && "border-status-open/25 bg-status-open-wash/50",
        tone === "wait" && "border-status-wait/25 bg-status-wait-wash/50",
        tone === "grape" && "border-grape/20 bg-grape-wash/50",
      )}
    >
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 font-heading text-3xl font-bold tabular-nums tracking-tight">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Seat bar: filled seats in vine, overflow waitlist shown as an amber tail. */
export function OccupancyBar({ seats, capacity, waitlist }: { seats: number; capacity: number; waitlist: number }) {
  const pct = capacity ? Math.min(100, Math.round((seats / capacity) * 100)) : 0;
  return (
    <div className="flex items-center gap-2" aria-label={`${seats} / ${capacity} dolu, ${waitlist} yedek`}>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full", pct >= 100 ? "bg-status-wait" : "bg-primary")} style={{ width: `${pct}%` }} />
      </div>
      <span className="w-20 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
        {seats}/{capacity}
        {waitlist ? <span className="text-status-wait"> +{waitlist}</span> : null}
      </span>
    </div>
  );
}
