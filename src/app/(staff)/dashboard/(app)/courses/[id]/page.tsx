import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus, Users } from "lucide-react";
import { requireStaff } from "@/server/auth";
import { loadCourseInScope, pickTerm, scopedGroups, scheduleText } from "@/server/panel/scope";
import { courseFormOptions } from "@/server/panel/options";
import { OPS_ROLES } from "@/components/panel/nav";
import { PageHeader } from "@/components/panel/page-header";
import { TermSelect } from "@/components/panel/ops/term-select";
import { OccupancyBar } from "@/components/panel/ops/stat";
import { StatusPill, GROUP_TONE } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { ageRangeLabel } from "@/domain/age";
import { CourseForm } from "../course-form";

export const metadata = { title: "Kurs" };
const STATE_TR = { open: "Yer var", waitlist: "Yedek liste", closed: "Kapalı", soon: "Yakında" } as const;

export default async function CoursePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ term?: string }>;
}) {
  const user = await requireStaff(OPS_ROLES);
  const { id } = await params;
  const sp = await searchParams;
  const course = await loadCourseInScope(user, Number(id)).catch(() => null);
  if (!course) notFound();
  const { terms, term } = await pickTerm(sp.term);
  const groups = term ? (await scopedGroups(user, term.id)).filter((g) => g.c.id === course.id) : [];
  const opts = await courseFormOptions(user);

  return (
    <div className="max-w-5xl">
      <Link href={`/dashboard/kurslar${term ? `?term=${term.id}` : ""}`} className="text-sm text-muted-foreground hover:text-foreground">
        Kurslar ve gruplar
      </Link>
      <PageHeader title={course.nameTr} description="Grupları ve kurs bilgilerini düzenleyin." />

      <section className="mb-8 rounded-2xl bg-card shadow-soft ring-1 ring-border/60">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5">
          <h2 className="font-heading text-base font-semibold">Gruplar</h2>
          <div className="flex flex-wrap gap-2">
            {term && <TermSelect terms={terms} value={term.id} />}
            <Link href={`/dashboard/courses/group?course=${course.id}&term=${term?.id ?? ""}`} className={buttonVariants({ size: "lg" })}>
              <Plus /> Grup ekle
            </Link>
          </div>
        </header>
        {groups.length === 0 ? (
          <p className="px-5 py-8 text-sm text-muted-foreground">Bu dönemde grup yok. Grup ekleyerek başvuruya açın.</p>
        ) : (
          <ul className="divide-y">
            {groups.map((g) => (
              <li key={g.g.id} className="grid items-center gap-3 px-5 py-3.5 md:grid-cols-[1fr_13rem_auto]">
                <div className="min-w-0">
                  <Link href={`/dashboard/courses/group?id=${g.g.id}`} className="font-medium hover:underline">
                    {[g.center?.name ?? "Merkez belirsiz", g.g.label].filter(Boolean).join(", ")}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {scheduleText(g.g)}
                    {ageRangeLabel(g.g.ageMin ?? course.ageMin, g.g.ageMax ?? course.ageMax) &&
                      `, ${ageRangeLabel(g.g.ageMin ?? course.ageMin, g.g.ageMax ?? course.ageMax)} yaş`}
                    {g.g.placementMethod === "lottery" ? ", kura" : ", başvuru sırası"}
                    {!g.g.published && ", yayında değil"}
                  </p>
                </div>
                {g.g.capacity ? (
                  <OccupancyBar seats={g.counts.seats} capacity={g.g.capacity} waitlist={g.counts.waitlist} />
                ) : (
                  <span className="text-xs text-muted-foreground">Kontenjan girilmedi</span>
                )}
                <div className="flex items-center gap-2">
                  <StatusPill tone={GROUP_TONE[g.state]}>{STATE_TR[g.state]}</StatusPill>
                  <Link href={`/dashboard/applications?group=${g.g.id}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                    <Users /> Başvurular
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <h2 className="mb-3 font-heading text-lg font-semibold">Kurs bilgileri</h2>
      <CourseForm course={course} {...opts} />
    </div>
  );
}
