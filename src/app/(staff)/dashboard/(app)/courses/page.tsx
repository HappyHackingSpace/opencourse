import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { CalendarRange, Plus } from "lucide-react";
import { db, schema } from "@/db";
import { requireStaff, scopeOf } from "@/server/auth";
import { pickTerm, scopedGroups, scheduleText } from "@/server/panel/scope";
import { OPS_ROLES } from "@/components/panel/nav";
import { PageHeader } from "@/components/panel/page-header";
import { TermSelect } from "@/components/panel/ops/term-select";
import { OccupancyBar } from "@/components/panel/ops/stat";
import { StatusPill, GROUP_TONE } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";

export const metadata = { title: "Kurslar ve gruplar" };
const STATE_TR = { open: "Yer var", waitlist: "Yedek liste", closed: "Kapalı", soon: "Yakında" } as const;

export default async function CoursesPage({ searchParams }: { searchParams: Promise<{ term?: string }> }) {
  const user = await requireStaff(OPS_ROLES);
  const sp = await searchParams;
  const { terms, term } = await pickTerm(sp.term);
  const scope = scopeOf(user);
  const courses = await db
    .select({ c: schema.courses, cat: schema.categories, dir: schema.directorates })
    .from(schema.courses)
    .innerJoin(schema.categories, eq(schema.categories.id, schema.courses.categoryId))
    .innerJoin(schema.directorates, eq(schema.directorates.id, schema.courses.directorateId))
    .where(scope === null ? undefined : eq(schema.courses.directorateId, scope))
    .orderBy(asc(schema.directorates.sortOrder), asc(schema.courses.nameTr));
  const groups = term ? await scopedGroups(user, term.id) : [];
  const byCourse = new Map<number, typeof groups>();
  for (const g of groups) byCourse.set(g.c.id, [...(byCourse.get(g.c.id) ?? []), g]);
  const canTerms = user.role === "admin" || user.role === "manager";

  return (
    <>
      <PageHeader
        title="Kurslar ve gruplar"
        description="Kursu bir kez tanımlayın; her dönem için merkez, gün-saat ve kontenjanıyla grup açın."
        actions={
          <>
            {term && <TermSelect terms={terms} value={term.id} />}
            {canTerms && (
              <Link href="/dashboard/courses/terms" className={buttonVariants({ variant: "outline", size: "lg" })}>
                <CalendarRange /> Dönemler
              </Link>
            )}
            <Link href="/dashboard/courses/new" className={buttonVariants({ size: "lg" })}>
              <Plus /> Yeni kurs
            </Link>
          </>
        }
      />

      <div className="overflow-hidden rounded-2xl bg-card shadow-soft ring-1 ring-border/60">
        <table className="w-full text-sm">
          <thead className="border-b bg-limestone text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">Kurs</th>
              <th className="hidden px-4 py-2.5 font-medium md:table-cell">Grup, gün ve saat</th>
              <th className="hidden w-56 px-4 py-2.5 font-medium lg:table-cell">Doluluk</th>
              <th className="w-32 px-4 py-2.5 font-medium">Durum</th>
            </tr>
          </thead>
          <tbody>
            {courses.map(({ c, cat, dir }) => {
              const gs = byCourse.get(c.id) ?? [];
              const href = `/dashboard/courses/${c.id}${term ? `?term=${term.id}` : ""}`;
              return (
                <tr key={c.id} className="border-b align-top last:border-b-0 hover:bg-limestone/60">
                  <td className="px-4 py-3">
                    <Link href={href} className="font-semibold hover:underline">
                      {c.nameTr}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {cat.nameTr}
                      {scope === null && ` · ${dir.shortTr}`}
                      {!c.published && " · yayında değil"}
                    </p>
                  </td>
                  <td className="hidden px-4 py-3 md:table-cell">
                    {gs.length === 0 ? (
                      <Link href={`/dashboard/courses/group?course=${c.id}&term=${term?.id ?? ""}`} className="text-xs text-primary hover:underline">
                        Bu dönem grup yok, grup ekle
                      </Link>
                    ) : (
                      <ul className="space-y-1.5">
                        {gs.map((g) => (
                          <li key={g.g.id} className="text-xs">
                            <Link href={`/dashboard/courses/group?id=${g.g.id}`} className="font-medium hover:underline">
                              {[g.center?.name, g.g.label].filter(Boolean).join(", ") || "Merkez belirsiz"}
                            </Link>
                            <span className="text-muted-foreground"> {scheduleText(g.g)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td className="hidden px-4 py-3 lg:table-cell">
                    <div className="space-y-2.5 pt-0.5">
                      {gs.map((g) =>
                        g.g.capacity ? (
                          <OccupancyBar key={g.g.id} seats={g.counts.seats} capacity={g.g.capacity} waitlist={g.counts.waitlist} />
                        ) : (
                          <p key={g.g.id} className="text-xs text-muted-foreground">Kontenjan yok</p>
                        ),
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col items-start gap-1.5">
                      {gs.map((g) => (
                        <StatusPill key={g.g.id} tone={GROUP_TONE[g.state]}>
                          {STATE_TR[g.state]}
                        </StatusPill>
                      ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
