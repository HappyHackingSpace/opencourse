import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireStaff } from "@/server/auth";
import { defaultTerm, loadCourseInScope, loadGroupInScope } from "@/server/panel/scope";
import { groupFormOptions } from "@/server/panel/options";
import { OPS_ROLES } from "@/components/panel/nav";
import { PageHeader } from "@/components/panel/page-header";
import { GroupForm } from "./group-form";

export const metadata = { title: "Grup" };

export default async function GroupPage({ searchParams }: { searchParams: Promise<{ id?: string; course?: string; term?: string }> }) {
  const user = await requireStaff(OPS_ROLES);
  const sp = await searchParams;
  let group: typeof schema.groups.$inferSelect | undefined;
  let course: typeof schema.courses.$inferSelect | null;
  if (sp.id) {
    const r = await loadGroupInScope(user, Number(sp.id)).catch(() => null);
    if (!r) notFound();
    group = r.g;
    course = r.c;
  } else {
    course = await loadCourseInScope(user, Number(sp.course)).catch(() => null);
  }
  if (!course) notFound();
  const termId = group?.termId ?? (Number(sp.term) || (await defaultTerm())?.id);
  if (!termId) notFound();
  const opts = await groupFormOptions(user, course.directorateId);
  const instructorIds = group
    ? (await db.select().from(schema.groupInstructors).where(eq(schema.groupInstructors.groupId, group.id))).map((r) => r.instructorId)
    : [];

  return (
    <div className="max-w-5xl">
      <Link href={`/dashboard/courses/${course.id}?term=${termId}`} className="text-sm text-muted-foreground hover:text-foreground">
        {course.nameTr}
      </Link>
      <PageHeader title={group ? `Grup: ${group.label ?? course.nameTr}` : "Yeni grup"} description={course.nameTr} />
      <GroupForm
        group={group}
        courseId={course.id}
        termId={termId}
        instructorIds={instructorIds}
        locked={Boolean(group?.lotteryDrawnAt)}
        {...opts}
      />
    </div>
  );
}
