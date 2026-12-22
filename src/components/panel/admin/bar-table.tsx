import { cn } from "@/lib/utils";

/** A data table whose value cells carry a proportional bar: readable as a chart and as a table. */
export function BarTable({
  caption,
  rows,
  unit = "",
  color = "var(--chart-1)",
  labelHeader = "Grup",
  valueHeader = "Sayı",
  showShare = true,
}: {
  caption: string;
  rows: { label: string; value: number }[];
  unit?: string;
  color?: string;
  labelHeader?: string;
  valueHeader?: string;
  showShare?: boolean;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const total = rows.reduce((s, r) => s + r.value, 0);
  return (
    <table className="w-full text-sm">
      <caption className="mb-3 text-left font-heading text-base font-semibold">{caption}</caption>
      <thead className="sr-only">
        <tr>
          <th scope="col">{labelHeader}</th>
          <th scope="col">{valueHeader}</th>
          {showShare && <th scope="col">Pay</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label} className="align-middle">
            <th scope="row" className="w-32 py-1.5 pr-3 text-left font-normal whitespace-nowrap text-muted-foreground">
              {r.label}
            </th>
            <td className="py-1.5">
              <div className="flex items-center gap-2.5">
                <div className="h-5 flex-1 rounded bg-muted/70" aria-hidden>
                  <div
                    className={cn("h-5 rounded", r.value === 0 && "opacity-0")}
                    style={{ width: `${(r.value / max) * 100}%`, background: color, minWidth: r.value ? 4 : 0 }}
                  />
                </div>
                <span className="w-10 text-right font-semibold tabular-nums">
                  {r.value}
                  {unit}
                </span>
              </div>
            </td>
            {showShare && (
              <td className="w-14 py-1.5 text-right text-xs text-muted-foreground tabular-nums">
                {total ? `%${Math.round((r.value / total) * 100)}` : ""}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Kpi({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "warn" }) {
  return (
    <div className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60 px-5 py-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={cn("mt-1 font-heading text-3xl font-bold tabular-nums", tone === "warn" && "text-status-wait")}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
