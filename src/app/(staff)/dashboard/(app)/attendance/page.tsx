import Link from "next/link";
import { ChevronLeft, ChevronRight, Table2 } from "lucide-react";
import { requireStaff } from "@/server/auth";
import { groupTitle, scopedGroup, scopedGroups } from "@/server/panel/admin-scope";
import { absenceCounts, attendanceFor, suggestedDates, traineesOf } from "@/server/panel/attendance";
import { PageHeader } from "@/components/panel/page-header";
import { EmptyState, inputCls } from "@/components/panel/admin/field";
import { RollCall } from "@/components/panel/admin/roll-call";
import { formatDays, formatTimeRange } from "@/domain/format";
import { todayIso } from "@/domain/age";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata = { title: "Yoklama" };

const fmtChip = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("tr-TR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ g?: string; d?: string }> }) {
  const user = await requireStaff(["admin", "manager", "staff", "instructor"]);
  const sp = await searchParams;
  const groupId = Number(sp.g);
  const group = groupId ? await scopedGroup(user, groupId) : null;

  if (!group) {
    const groups = (await scopedGroups(user)).filter((g) => g.days.length && g.centerId);
    const byTerm = Map.groupBy(groups, (g) => g.termName);
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title="Yoklama" description="Grubunuzu seçin; kursiyerleri var, yok ya da izinli işaretleyin." />
        {!groups.length ? (
          <EmptyState
            title="Size bağlı grup yok"
            text={user.role === "instructor" ? "Grubunuz tanımlandığında burada görünür. Müdürlük personeline başvurun." : "Gün ve saati belli olan grup bulunmuyor."}
          />
        ) : (
          <div className="space-y-6">
            {[...byTerm].map(([term, list]) => (
              <section key={term}>
                <h2 className="mb-2 text-sm font-semibold text-muted-foreground">{term}</h2>
                <ul className="divide-y rounded-2xl bg-card shadow-soft ring-1 ring-border/60">
                  {list.map((g) => (
                    <li key={g.id}>
                      <Link href={`/dashboard/attendance?g=${g.id}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-muted/60">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">
                            {g.courseName}
                            {g.label ? ` (${g.label.toLocaleLowerCase("tr")})` : ""}
                          </p>
                          <p className="truncate text-sm text-muted-foreground">
                            {g.centerName} · {formatDays(g.days, "tr")} {formatTimeRange(g.startTime, g.endTime)}
                          </p>
                        </div>
                        <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    );
  }

  const chips = suggestedDates(group);
  const date = sp.d && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : chips.includes(todayIso())
        ? todayIso()
        : todayIso() < group.classesStart
          ? (chips[0] ?? todayIso())
          : (chips.filter((c) => c <= todayIso()).at(-1) ?? chips[0] ?? todayIso());
  const [trainees, marks, absences] = await Promise.all([traineesOf(group.id), attendanceFor(group.id, date), absenceCounts(group.id)]);

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/dashboard/attendance" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden /> Gruplar
      </Link>
      <PageHeader
        title={`${group.courseName}${group.label ? ` (${group.label.toLocaleLowerCase("tr")})` : ""}`}
        description={`${group.centerName ?? ""} · ${formatDays(group.days, "tr")} ${formatTimeRange(group.startTime, group.endTime)}`}
        actions={
          user.role !== "instructor" ? (
            <Button variant="outline" render={<Link href={`/dashboard/attendance/${group.id}`} />}>
              <Table2 /> Devam tablosu
            </Button>
          ) : undefined
        }
      />
      <form className="mb-5 flex flex-wrap items-center gap-2" action="/dashboard/attendance">
        <input type="hidden" name="g" value={group.id} />
        {chips.map((c) => (
          <Link
            key={c}
            href={`/dashboard/attendance?g=${group.id}&d=${c}`}
            aria-current={c === date ? "date" : undefined}
            className={cn(
              "rounded-full border px-3.5 py-2 text-sm font-medium transition-colors",
              c === date ? "border-basalt bg-basalt text-white" : "bg-card hover:bg-muted",
            )}
          >
            {c === todayIso() ? "Bugün" : fmtChip(c)}
          </Link>
        ))}
        <label className="sr-only" htmlFor="d">Başka tarih</label>
        <input id="d" type="date" name="d" defaultValue={date} className={cn(inputCls, "h-9 w-auto")} />
        <Button type="submit" variant="outline" size="lg">Göster</Button>
      </form>
      {!trainees.length ? (
        <EmptyState title="Bu grupta kesin kayıtlı kursiyer yok" text="Kesin kayıt yapıldıkça yoklama listesi dolar." />
      ) : (
        <RollCall
          key={`${group.id}-${date}`}
          groupId={group.id}
          date={date}
          absenceLimit={group.absenceLimit}
          people={trainees.map((t) => ({
            personId: t.personId,
            name: `${t.firstName} ${t.lastName}`,
            absences: absences.get(t.personId) ?? 0,
            healthNote: t.healthNote,
            emergency: t.emergencyPhone ? { name: t.emergencyName ?? "", relation: t.emergencyRelation ?? "", phone: t.emergencyPhone } : null,
            status: marks.get(t.personId) ?? null,
          }))}
        />
      )}
      <p className="sr-only">{groupTitle(group)}</p>
    </div>
  );
}
