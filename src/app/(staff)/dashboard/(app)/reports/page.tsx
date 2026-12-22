import { getSettings, shortName } from "@/lib/site";
import { FileSpreadsheet } from "lucide-react";
import { requireStaff } from "@/server/auth";
import { dailySummary, termReport, termsList, type TermReport } from "@/server/panel/reports";
import { PageHeader } from "@/components/panel/page-header";
import { BarTable, Kpi } from "@/components/panel/admin/bar-table";
import { PrintButton } from "@/components/panel/admin/print-button";
import { CopyButton } from "@/components/panel/admin/copy-button";
import { selectCls } from "@/components/panel/admin/field";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata = { title: "Raporlar" };

const pct = (x: number) => `%${Math.round(x * 100)}`;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ term?: string; vs?: string }> }) {
  const user = await requireStaff(["admin", "manager", "staff", "executive"]);
  const sp = await searchParams;
  const terms = await termsList();
  const current = terms.find((t) => String(t.id) === sp.term) ?? terms.find((t) => t.active) ?? terms[0];
  const vs = terms.find((t) => String(t.id) === sp.vs && t.id !== current?.id);
  const [rep, cmp, daily] = await Promise.all([
    termReport(user, current?.id),
    vs ? termReport(user, vs.id) : Promise.resolve(null),
    dailySummary(user),
  ]);
  const scopeName = user.directorate?.nameTr ?? "Tüm müdürlükler";
  const dateStr = daily.date.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Istanbul" });
  const summaryText = `${shortName(await getSettings())} kurslar, ${dateStr} (${scopeName}): bugün ${daily.applications} başvuru (${daily.online} online, ${daily.desk} masa), ${daily.enrolled} kesin kayıt. Doluluk ${pct(rep.totals.occupancyRate)}, yedekte ${rep.totals.waitlist} kişi. 24 saatte dolacak davet: ${daily.expiringInvites}.`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Raporlar"
        description={`${scopeName} · ${current?.name ?? ""}`}
        actions={
          <>
            <Button variant="outline" render={<a href={`/dashboard/reports/export?term=${current?.id ?? ""}`} />}>
              <FileSpreadsheet /> Excel&apos;e aktar
            </Button>
            <PrintButton />
          </>
        }
      />

      <form className="flex flex-wrap items-end gap-3 rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-4 no-print" action="/dashboard/reports">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Dönem
          <select name="term" defaultValue={current?.id} className={cn(selectCls, "w-64")}>
            {terms.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Karşılaştır
          <select name="vs" defaultValue={vs?.id ?? ""} className={cn(selectCls, "w-64")}>
            <option value="">Karşılaştırma yok</option>
            {terms.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </label>
        <Button type="submit" variant="secondary" size="lg">Göster</Button>
      </form>

      <section className="grid gap-4 lg:grid-cols-[1fr_360px] lg:items-start">
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <Kpi label="Doluluk" value={pct(rep.totals.occupancyRate)} hint={`${rep.totals.seats} / ${rep.totals.capacity} yer`} />
          <Kpi label="Kesin kayıt" value={String(rep.totals.enrolled)} hint={`${rep.totals.completed} tamamladı`} />
          <Kpi label="Yedek listede" value={String(rep.totals.waitlist)} />
          <Kpi
            label="Bırakma oranı"
            value={pct(rep.totals.dropoutRate)}
            hint={`${rep.totals.dropped} kişi bıraktı ya da çıkarıldı`}
            tone={rep.totals.dropoutRate > 0.2 ? "warn" : undefined}
          />
        </div>
        <div className="rounded-xl bg-basalt p-5 text-white">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-heading text-base font-semibold">Cep Başkan günlük özet</p>
              <p className="text-xs text-white/60">{dateStr}</p>
            </div>
            <CopyButton text={summaryText} />
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
            {[
              ["Başvuru", daily.applications],
              ["Kesin kayıt", daily.enrolled],
              ["SMS", daily.smsSent],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg bg-white/8 py-2.5">
                <dd className="font-heading text-2xl font-bold tabular-nums">{v}</dd>
                <dt className="text-xs text-white/70">{k}</dt>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-white/75">
            {daily.online} online, {daily.desk} masadan başvuru. 24 saat içinde süresi dolacak {daily.expiringInvites} davet var.
          </p>
        </div>
      </section>

      {cmp && vs && <Comparison a={{ name: current!.name, r: rep }} b={{ name: vs.name, r: cmp }} />}

      <section className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-5">
        <h2 className="mb-1 font-heading text-base font-semibold">Gruplara göre doluluk</h2>
        <p className="mb-4 text-sm text-muted-foreground">Asil, davetli ve kesin kayıtlılar dolu yer sayılır.</p>
        <div role="region" aria-label="Rapor tablosu" tabIndex={0} className="relative overflow-x-auto rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <table className="w-full text-sm">
            <thead className="border-b text-left">
              <tr>
                <th scope="col" className="py-2 pr-3 font-semibold">Grup</th>
                <th scope="col" className="w-[40%] py-2 pr-3 font-semibold">Doluluk</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Dolu / kontenjan</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Yedek</th>
                <th scope="col" className="py-2 text-right font-semibold">Kura bekleyen</th>
              </tr>
            </thead>
            <tbody>
              {rep.occupancy.map((g) => {
                const rate = g.capacity ? g.seats / g.capacity : 0;
                return (
                  <tr key={g.groupId} className="border-b last:border-0">
                    <th scope="row" className="py-2 pr-3 text-left font-normal">{g.label}</th>
                    <td className="py-2 pr-3">
                      <div className="h-2.5 rounded-full bg-muted" aria-hidden>
                        <div
                          className="h-2.5 rounded-full"
                          style={{ width: `${Math.min(100, rate * 100)}%`, background: rate >= 1 ? "var(--chart-3)" : "var(--chart-1)" }}
                        />
                      </div>
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">{g.seats} / {g.capacity} <span className="text-muted-foreground">({pct(rate)})</span></td>
                    <td className="py-2 pr-3 text-right tabular-nums">{g.waitlist}</td>
                    <td className="py-2 text-right tabular-nums">{g.pending}</td>
                  </tr>
                );
              })}
              {!rep.occupancy.length && (
                <tr><td colSpan={5} className="py-8 text-center text-muted-foreground">Bu dönemde kontenjanı tanımlı grup yok.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-5">
          <BarTable caption="Yaş dağılımı" labelHeader="Yaş" rows={rep.ageBands} />
          <p className="mt-2 text-xs text-muted-foreground">Yaş, dönemin ders başlangıç tarihine göre hesaplanır.</p>
        </div>
        <div className="space-y-6 rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-5">
          <BarTable caption="Cinsiyet" labelHeader="Cinsiyet" rows={rep.gender} color="var(--chart-2)" />
          <BarTable caption="Başvuru kanalı" labelHeader="Kanal" rows={rep.channel} color="var(--chart-4)" />
        </div>
        <div className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-5 lg:col-span-2">
          <BarTable caption="Mahalle dağılımı" labelHeader="Mahalle" rows={rep.hoods} color="var(--chart-3)" />
        </div>
      </section>
      <p className="text-xs text-muted-foreground">
        Bu sayfada kişi adı yer almaz. Rapor {new Date().toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" })} itibarıyla hazırlandı.
      </p>
    </div>
  );
}

function Comparison({ a, b }: { a: { name: string; r: TermReport }; b: { name: string; r: TermReport } }) {
  // Last flag: true when a lower value is the good direction (cancel and dropout rates).
  const rows: [string, (r: TermReport) => number, (n: number) => string, boolean][] = [
    ["Başvuru", (r) => r.totals.applications, String, false],
    ["Kesin kayıt", (r) => r.totals.enrolled, String, false],
    ["Tamamlayan", (r) => r.totals.completed, String, false],
    ["Doluluk", (r) => r.totals.occupancyRate, pct, false],
    ["İptal oranı", (r) => r.totals.cancelRate, pct, true],
    ["Bırakma oranı", (r) => r.totals.dropoutRate, pct, true],
  ];
  return (
    <section className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-5">
      <h2 className="mb-4 font-heading text-base font-semibold">Dönem karşılaştırması</h2>
      <table className="w-full max-w-2xl text-sm">
        <thead className="border-b text-left">
          <tr>
            <th scope="col" className="py-2 font-semibold">Ölçüt</th>
            <th scope="col" className="py-2 text-right font-semibold">{a.name}</th>
            <th scope="col" className="py-2 text-right font-semibold">{b.name}</th>
            <th scope="col" className="py-2 text-right font-semibold">Fark</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, get, f, lowerBetter]) => {
            const x = get(a.r);
            const y = get(b.r);
            const d = x - y;
            const isRate = f === pct;
            const good = lowerBetter ? d < 0 : d > 0;
            return (
              <tr key={label} className="border-b last:border-0">
                <th scope="row" className="py-2 text-left font-normal">{label}</th>
                <td className="py-2 text-right tabular-nums">{f(x)}</td>
                <td className="py-2 text-right tabular-nums">{f(y)}</td>
                <td className={cn("py-2 text-right tabular-nums", d === 0 ? "text-muted-foreground" : good ? "text-status-open" : "text-destructive")}>
                  {d > 0 ? "+" : ""}
                  {isRate ? `${Math.round(d * 100)} puan` : d}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
