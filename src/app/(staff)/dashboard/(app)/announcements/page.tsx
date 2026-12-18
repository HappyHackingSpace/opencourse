import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Plus } from "lucide-react";
import { db, schema } from "@/db";
import { requireStaff, scopeOf } from "@/server/auth";
import { PageHeader } from "@/components/panel/page-header";
import { EmptyState } from "@/components/panel/admin/field";
import { StatusPill } from "@/components/status-badge";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Duyurular" };

export default async function AnnouncementsPage() {
  const user = await requireStaff(["admin", "manager", "staff"]);
  const scope = scopeOf(user);
  const list = await db
    .select({ a: schema.announcements, dir: schema.directorates.shortTr })
    .from(schema.announcements)
    .leftJoin(schema.directorates, eq(schema.directorates.id, schema.announcements.directorateId))
    .where(scope !== null ? eq(schema.announcements.directorateId, scope) : undefined)
    .orderBy(desc(schema.announcements.date));

  return (
    <div>
      <PageHeader
        title="Duyurular ve etkinlikler"
        description="Kayıt tarihleri, gösteriler ve sergiler. Yayındaki kayıtlar sitenin anasayfasında ve duyurular sayfasında görünür."
        actions={
          <Button render={<Link href="/dashboard/announcements/new" />}>
            <Plus /> Yeni duyuru
          </Button>
        }
      />
      {!list.length ? (
        <EmptyState title="Henüz duyuru yok" text="İlk duyurunuzu oluşturun." />
      ) : (
        <ul className="divide-y rounded-2xl bg-card shadow-soft ring-1 ring-border/60">
          {list.map(({ a, dir }) => (
            <li key={a.id}>
              <Link href={`/dashboard/announcements/${a.id}`} className="flex flex-col gap-1 px-5 py-4 hover:bg-muted/50 sm:flex-row sm:items-center sm:gap-4">
                <time className="w-28 shrink-0 text-sm text-muted-foreground tabular-nums">
                  {a.date.split("-").reverse().join(".")}
                </time>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{a.titleTr}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {a.kind === "event" ? "Etkinlik" : "Duyuru"}
                    {dir ? ` · ${dir}` : " · Belediye geneli"}
                    {a.location ? ` · ${a.location}` : ""}
                    {!a.titleKmr || !a.titleZza ? " · Kürtçe çevirisi eksik" : ""}
                  </p>
                </div>
                <StatusPill tone={a.published ? "open" : "closed"}>{a.published ? "Yayında" : "Taslak"}</StatusPill>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
