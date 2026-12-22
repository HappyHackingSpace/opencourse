import Link from "next/link";
import { redirect } from "next/navigation";
import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { AlarmClock, Inbox, UserPlus } from "lucide-react";
import { db, schema } from "@/db";
import { requireStaff } from "@/server/auth";
import { pickTerm, scopedGroups } from "@/server/panel/scope";
import { PageHeader } from "@/components/panel/page-header";
import { OccupancyBar, Stat } from "@/components/panel/ops/stat";
import { TermSelect } from "@/components/panel/ops/term-select";
import { StatusPill, GROUP_TONE } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { todayIso } from "@/domain/age";
import { formatPhone } from "@/domain/phone";

export const metadata = { title: "Gösterge" };

const STATE_TR = { open: "Yer var", waitlist: "Yedek liste", closed: "Kapalı", soon: "Yakında" } as const;

const hoursFromNow = (h: number) => new Date(Date.now() + h * 3600_000);

function istanbulMidnight(iso: string) {
  return new Date(`${iso}T00:00:00+03:00`);
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ term?: string; access?: string }> }) {
  const user = await requireStaff();
  if (user.role === "instructor") redirect("/dashboard/attendance");
  const sp = await searchParams;
  const { terms, term } = await pickTerm(sp.term);
  const exec = user.role === "executive";

  const fill = (g: { g: { capacity: number | null }; counts: { seats: number; waitlist: number } }) =>
    g.g.capacity ? (g.counts.seats + g.counts.waitlist) / g.g.capacity : -1;
  // Fullest groups first: that is where the desk needs to act; groups without capacity go last.
  const groups = (term ? await scopedGroups(user, term.id) : []).sort((a, b) => fill(b) - fill(a));
  const ids = groups.map((g) => g.g.id);
  const configured = groups.filter((g) => g.g.capacity);
  const capacity = configured.reduce((s, g) => s + (g.g.capacity ?? 0), 0);
  const seats = groups.reduce((s, g) => s + g.counts.seats, 0);
  const waitlist = groups.reduce((s, g) => s + g.counts.waitlist, 0);
  const pending = groups.reduce((s, g) => s + g.counts.pending, 0);

  const today = todayIso();
  const dayStart = istanbulMidnight(today);
  const wd = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7;
  const weekStart = new Date(dayStart.getTime() - wd * 86400_000);

  const recent = ids.length
    ? await db
        .select({ createdAt: schema.applications.createdAt, channel: schema.applications.channel })
        .from(schema.applications)
        .where(and(inArray(schema.applications.groupId, ids), gte(schema.applications.createdAt, weekStart)))
    : [];
  const todayCount = recent.filter((r) => r.createdAt >= dayStart).length;
  const weekDesk = recent.filter((r) => r.channel === "desk").length;

  const soon = hoursFromNow(24);
  const expiring = ids.length
    ? await db
        .select({ a: schema.applications, p: schema.persons })
        .from(schema.applications)
        .innerJoin(schema.persons, eq(schema.persons.id, schema.applications.personId))
        .where(
          and(
            inArray(schema.applications.groupId, ids),
            eq(schema.applications.status, "invited"),
            lte(schema.applications.inviteExpiresAt, soon),
          ),
        )
        .orderBy(asc(schema.applications.inviteExpiresAt))
        .limit(12)
    : [];
  const groupById = new Map(groups.map((g) => [g.g.id, g]));
  const fmtDT = (d: Date | null) =>
    d ? d.toLocaleString("tr-TR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" }) : "-";

  return (
    <>
      {sp.access === "denied" && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-2.5 text-sm text-destructive">
          Bu sayfayı açma yetkiniz yok.
        </p>
      )}
      <PageHeader
        title="Gösterge"
        description={user.directorate ? user.directorate.nameTr : "Tüm müdürlükler"}
        actions={
          <>
            {term && <TermSelect terms={terms} value={term.id} />}
            {!exec && (
              <Link href="/dashboard/desk" className={buttonVariants({ size: "lg" })}>
                <UserPlus /> Masadan kayıt
              </Link>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Bugünkü başvuru" value={todayCount} hint={`Bu hafta ${recent.length}, ${weekDesk} masadan`} />
        <Stat label="Dolu kontenjan" value={seats} hint={`${capacity} kişilik kontenjandan`} tone="vine" />
        <Stat label="Boş kontenjan" value={Math.max(0, capacity - seats)} hint={`${configured.length} grupta`} />
        <Stat label="Yedekte bekleyen" value={waitlist} tone="wait" />
        <Stat label="Kura bekleyen" value={pending} tone="grape" hint="Ön kayıt" />
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <section className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60">
          <header className="flex items-center justify-between border-b px-5 py-3.5">
            <h2 className="font-heading text-base font-semibold">Grupların doluluğu</h2>
            <span className="text-xs text-muted-foreground">{groups.length} grup</span>
          </header>
          <ul className="divide-y">
            {groups.length === 0 && <li className="px-5 py-8 text-sm text-muted-foreground">Bu dönemde grup yok.</li>}
            {groups.map((g) => (
              <li key={g.g.id} className="grid items-center gap-x-4 gap-y-1.5 px-5 py-3 sm:grid-cols-[1fr_14rem_6.5rem]">
                <div className="min-w-0">
                  {exec ? (
                    <p className="truncate text-sm font-medium">{g.label}</p>
                  ) : (
                    <Link href={`/dashboard/applications?group=${g.g.id}`} className="truncate text-sm font-medium hover:underline">
                      {g.label}
                    </Link>
                  )}
                  {!user.directorate && <p className="text-xs text-muted-foreground">{g.directorate.shortTr}</p>}
                </div>
                {g.g.capacity ? (
                  <OccupancyBar seats={g.counts.seats} capacity={g.g.capacity} waitlist={g.counts.waitlist} />
                ) : (
                  <span className="text-xs text-muted-foreground">Kontenjan girilmedi</span>
                )}
                <StatusPill tone={GROUP_TONE[g.state]} className="justify-self-start sm:justify-self-end">
                  {g.g.placementMethod === "lottery" && !g.g.lotteryDrawnAt && g.state === "open" ? "Kura" : STATE_TR[g.state]}
                </StatusPill>
              </li>
            ))}
          </ul>
        </section>

        <section className="h-fit rounded-2xl bg-card shadow-soft ring-1 ring-border/60">
          <header className="flex items-center gap-2 border-b px-5 py-3.5">
            <AlarmClock className="size-4 text-status-wait" />
            <h2 className="font-heading text-base font-semibold">24 saat içinde dolacak davetler</h2>
          </header>
          {expiring.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-5 py-10 text-center text-sm text-muted-foreground">
              <Inbox className="size-6" />
              Süresi dolmak üzere davet yok.
            </div>
          ) : exec ? (
            <p className="px-5 py-6 text-sm">
              <span className="font-heading text-2xl font-bold">{expiring.length}</span> davetin süresi 24 saat içinde doluyor.
            </p>
          ) : (
            <ul className="divide-y">
              {expiring.map(({ a, p }) => (
                <li key={a.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <Link href={`/dashboard/trainees/${p.id}`} className="block truncate text-sm font-medium hover:underline">
                      {p.firstName} {p.lastName}
                    </Link>
                    <p className="truncate text-xs text-muted-foreground">
                      {groupById.get(a.groupId)?.label} · {formatPhone(a.contactPhone)}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-status-wait tabular-nums">{fmtDT(a.inviteExpiresAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
