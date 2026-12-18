import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/server/auth";
import { scopedGroup } from "@/server/panel/admin-scope";
import { absenceCounts, matrix, traineesOf } from "@/server/panel/attendance";
import { PageHeader } from "@/components/panel/page-header";
import { EmptyState, inputCls } from "@/components/panel/admin/field";
import { ActionForm, SubmitButton } from "@/components/panel/admin/action-form";
import { StatusPill } from "@/components/status-badge";
import { removeEnrollment } from "../actions";
import { cn } from "@/lib/utils";

export const metadata = { title: "Devam tablosu" };

const MARK = { present: "✓", absent: "✗", excused: "İ" } as const;
const MARK_CLS = { present: "text-status-open", absent: "bg-red-50 font-bold text-destructive", excused: "text-status-wait" } as const;
const ENR_LABEL = { active: "Aktif", completed: "Tamamladı", dropped: "Bıraktı", removed: "Çıkarıldı" } as const;
const ENR_TONE = { active: "open", completed: "grape", dropped: "closed", removed: "danger" } as const;

export default async function AttendanceMatrix({ params }: { params: Promise<{ groupId: string }> }) {
  const user = await requireStaff(["admin", "manager", "staff"]);
  const g = await scopedGroup(user, Number((await params).groupId));
  if (!g) notFound();
  const [people, { dates, cells }, abs] = await Promise.all([traineesOf(g.id, true), matrix(g.id), absenceCounts(g.id)]);
  const canRemove = user.role === "admin" || user.role === "manager";
  const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", timeZone: "UTC" });

  return (
    <div>
      <Link href={`/dashboard/attendance?g=${g.id}`} className="mb-3 inline-flex text-sm text-muted-foreground hover:text-foreground">
        Yoklamaya dön
      </Link>
      <PageHeader
        title="Devam tablosu"
        description={`${g.courseName}${g.label ? ` (${g.label.toLocaleLowerCase("tr")})` : ""} · ${g.centerName ?? ""} · devamsızlık sınırı ${g.absenceLimit} ders`}
      />
      {!people.length ? (
        <EmptyState title="Kursiyer yok" />
      ) : (
        <div role="region" aria-label="Yoklama tablosu" tabIndex={0} className="relative overflow-x-auto rounded-2xl bg-card shadow-soft ring-1 ring-border/60 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <table className="w-full text-sm">
            <caption className="sr-only">Ders tarihlerine göre devam: ✓ var, ✗ yok, İ izinli</caption>
            <thead>
              <tr className="border-b bg-muted/50">
                <th scope="col" className="sticky left-0 z-10 bg-muted px-3 py-2 text-left font-semibold">Kursiyer</th>
                <th scope="col" className="px-2 py-2 text-center font-semibold">Yok</th>
                {dates.map((d) => (
                  <th key={d} scope="col" className="px-1.5 py-2 text-center text-xs font-medium whitespace-nowrap text-muted-foreground">
                    {short(d)}
                  </th>
                ))}
                <th scope="col" className="px-3 py-2 text-left font-semibold">Durum</th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => {
                const n = abs.get(p.personId) ?? 0;
                const over = n >= g.absenceLimit;
                return (
                  <tr key={p.personId} className="border-b last:border-0">
                    <th scope="row" className="sticky left-0 z-10 bg-card px-3 py-2 text-left font-medium whitespace-nowrap">
                      {p.firstName} {p.lastName}
                    </th>
                    <td className={cn("px-2 py-2 text-center tabular-nums", over && "font-bold text-destructive")}>{n}</td>
                    {dates.map((d) => {
                      const s = cells.get(`${p.personId}|${d}`);
                      return (
                        <td key={d} className={cn("px-1.5 py-2 text-center", s && MARK_CLS[s])}>
                          {s ? MARK[s] : <span className="text-muted-foreground/40">·</span>}
                        </td>
                      );
                    })}
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <StatusPill tone={ENR_TONE[p.enrollmentStatus]}>{ENR_LABEL[p.enrollmentStatus]}</StatusPill>
                        {canRemove && over && p.enrollmentStatus === "active" && (
                          <ActionForm action={removeEnrollment} className="flex items-center gap-1.5" confirm="Kursiyer kurstan çıkarılsın mı?">
                            <input type="hidden" name="enrollmentId" value={p.enrollmentId} />
                            <input name="reason" required placeholder="Gerekçe" aria-label="Çıkarma gerekçesi" className={cn(inputCls, "h-8 w-36")} />
                            <SubmitButton size="sm" variant="destructive">Çıkar</SubmitButton>
                          </ActionForm>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        ✓ var · ✗ yok · İ izinli. Sınırı aşan kursiyer müdürlük kararıyla &quot;çıkarıldı&quot; yapılabilir.
      </p>
    </div>
  );
}
