import Link from "next/link";
import { requireStaff } from "@/server/auth";
import { scopedGroup, scopedGroups } from "@/server/panel/admin-scope";
import { enrollmentsForGroup } from "@/server/panel/certificates";
import { PageHeader } from "@/components/panel/page-header";
import { EmptyState } from "@/components/panel/admin/field";
import { CertTable } from "@/components/panel/admin/cert-table";
import { todayIso } from "@/domain/age";
import { cn } from "@/lib/utils";

export const metadata = { title: "Belgeler" };

export default async function CertificatesPage({ searchParams }: { searchParams: Promise<{ g?: string }> }) {
  const user = await requireStaff(["admin", "manager", "staff"]);
  const sp = await searchParams;
  const groups = (await scopedGroups(user)).filter((g) => g.centerId);
  const ended = groups.filter((g) => g.classesEnd < todayIso());
  const selected = sp.g ? await scopedGroup(user, Number(sp.g)) : (ended.at(-1) ?? groups[0] ?? null);
  const rows = selected ? await enrollmentsForGroup(selected.id) : [];
  const byTerm = Map.groupBy(groups, (g) => g.termName);

  return (
    <div>
      <PageHeader
        title="Belgeler"
        description="Kursu tamamlayanlara QR kodlu katılım belgesi üretin. Belgeler bu sitedeki doğrulama sayfasından doğrulanabilir."
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <nav aria-label="Gruplar" className="max-h-72 min-w-0 space-y-4 overflow-y-auto rounded-2xl bg-card p-2 shadow-soft ring-1 ring-border/60 lg:max-h-[calc(100vh-10rem)] lg:bg-transparent lg:p-0 lg:shadow-none lg:ring-0">
          {[...byTerm].map(([term, list]) => (
            <div key={term}>
              <p className="mb-1.5 px-1 text-xs font-semibold text-muted-foreground">{term}</p>
              <ul className="space-y-0.5">
                {list.map((g) => (
                  <li key={g.id}>
                    <Link
                      href={`/dashboard/certificates?g=${g.id}`}
                      aria-current={selected?.id === g.id ? "page" : undefined}
                      className={cn(
                        "block rounded-lg px-3 py-2 text-sm hover:bg-muted",
                        selected?.id === g.id && "bg-card font-medium ring-1 ring-border",
                      )}
                    >
                      {g.courseName}
                      <span className="block text-xs text-muted-foreground">
                        {[g.centerName, g.label].filter(Boolean).join(" · ")}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="min-w-0">
          {!selected ? (
            <EmptyState title="Grup yok" />
          ) : (
            <>
              <div className="mb-4">
                <h2 className="font-heading text-lg font-semibold">
                  {selected.courseName}
                  {selected.label ? ` (${selected.label.toLocaleLowerCase("tr")})` : ""}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {selected.centerName} · {selected.termName} · {selected.classesStart.split("-").reverse().join(".")} - {selected.classesEnd.split("-").reverse().join(".")}
                </p>
              </div>
              {!rows.length ? (
                <EmptyState title="Bu grupta kesin kayıtlı kursiyer yok" />
              ) : (
                <CertTable
                  groupId={selected.id}
                  canRevoke={user.role === "admin" || user.role === "manager"}
                  rows={rows.map((r) => ({
                    enrollmentId: r.enrollmentId,
                    status: r.status,
                    name: `${r.firstName} ${r.lastName}`,
                    certId: r.certId,
                    certNumber: r.certNumber,
                    verifyCode: r.verifyCode,
                  }))}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
