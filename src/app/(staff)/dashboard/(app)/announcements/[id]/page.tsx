import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireStaff, scopeOf } from "@/server/auth";
import { PageHeader } from "@/components/panel/page-header";
import { AnnouncementForm } from "@/components/panel/admin/announcement-form";
import { todayIso } from "@/domain/age";

export const metadata = { title: "Duyuru" };

export default async function AnnouncementEdit({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaff(["admin", "manager", "staff"]);
  const { id } = await params;
  const scope = scopeOf(user);
  const isNew = id === "new";
  const a = isNew ? null : await db.query.announcements.findFirst({ where: eq(schema.announcements.id, Number(id)) });
  if (!isNew && (!a || (scope !== null && a.directorateId !== scope))) notFound();
  const directorates =
    scope === null
      ? (await db.select().from(schema.directorates)).map((d) => ({ id: d.id, name: d.nameTr }))
      : null;
  return (
    <div>
      <Link href="/dashboard/announcements" className="mb-3 inline-flex text-sm text-muted-foreground hover:text-foreground">Duyurular</Link>
      <PageHeader title={isNew ? "Yeni duyuru" : (a!.titleTr ?? "Duyuru")} />
      <AnnouncementForm
        directorates={directorates}
        a={a ?? { kind: "announcement", date: todayIso(), published: true, directorateId: scope }}
      />
    </div>
  );
}
