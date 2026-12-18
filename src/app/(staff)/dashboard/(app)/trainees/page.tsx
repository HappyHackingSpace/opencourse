import Link from "next/link";
import { and, asc, eq, inArray, like, or, sql } from "drizzle-orm";
import { Search } from "lucide-react";
import { db, schema } from "@/db";
import { ACTIVE_STATUSES } from "@/db/schema";
import { requireStaff, scopeOf } from "@/server/auth";
import { OPS_ROLES } from "@/components/panel/nav";
import { PageHeader } from "@/components/panel/page-header";
import { inputCls } from "@/components/panel/ops/form";
import { maskTckn } from "@/domain/tckn";
import { formatPhone } from "@/domain/phone";

export const metadata = { title: "Kursiyerler" };

export default async function TraineesPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const user = await requireStaff(OPS_ROLES);
  const sp = await searchParams;
  const scope = scopeOf(user);
  const q = sp.q?.trim();
  const page = Math.max(1, Number(sp.page) || 1);
  const PER = 50;

  const conds = [];
  if (scope !== null) conds.push(eq(schema.courses.directorateId, scope));
  if (q) {
    const digits = q.replace(/\D/g, "");
    conds.push(
      or(
        like(sql`(${schema.persons.firstName} || ' ' || ${schema.persons.lastName})`, `%${q}%`),
        digits ? like(schema.persons.tckn, `%${digits}%`) : undefined,
        digits ? like(schema.persons.phone, `%${digits}%`) : undefined,
        digits ? like(schema.applications.contactPhone, `%${digits}%`) : undefined,
      )!,
    );
  }
  const activeCase = sql<number>`sum(case when ${inArray(schema.applications.status, ACTIVE_STATUSES)} then 1 else 0 end)`;
  const rows = await db
    .select({
      p: schema.persons,
      apps: sql<number>`count(${schema.applications.id})`,
      active: activeCase,
      contact: sql<string>`max(${schema.applications.contactPhone})`,
    })
    .from(schema.persons)
    .innerJoin(schema.applications, eq(schema.applications.personId, schema.persons.id))
    .innerJoin(schema.groups, eq(schema.groups.id, schema.applications.groupId))
    .innerJoin(schema.courses, eq(schema.courses.id, schema.groups.courseId))
    .where(conds.length ? and(...conds) : undefined)
    .groupBy(schema.persons.id)
    .orderBy(asc(schema.persons.lastName), asc(schema.persons.firstName))
    .limit(PER + 1)
    .offset((page - 1) * PER);
  const more = rows.length > PER;
  const list = rows.slice(0, PER);
  const pageHref = (n: number) => `?${new URLSearchParams({ ...(q ? { q } : {}), page: String(n) })}`;

  return (
    <>
      <PageHeader title="Kursiyerler" description="Müdürlüğünüzün kurslarına başvurmuş kişiler." />
      <form className="mb-4 flex max-w-xl gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <input name="q" defaultValue={q} aria-label="Ara" placeholder="Ad soyad, TC ya da telefon" className={`${inputCls} h-10 pl-8`} />
        </div>
      </form>
      <div role="region" aria-label="Kursiyer listesi" tabIndex={0} className="relative overflow-x-auto rounded-2xl bg-card shadow-soft ring-1 ring-border/60 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b bg-limestone text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">Ad soyad</th>
              <th className="px-4 py-2.5 font-medium">TC kimlik no</th>
              <th className="px-4 py-2.5 font-medium">Telefon</th>
              <th className="px-4 py-2.5 font-medium">Mahalle</th>
              <th className="px-4 py-2.5 text-right font-medium">Etkin başvuru</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {list.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-muted-foreground">
                  {q ? "Aramaya uyan kişi yok." : "Henüz kursiyer yok."}
                </td>
              </tr>
            )}
            {list.map(({ p, active, contact }) => (
              <tr key={p.id} className="hover:bg-limestone/60">
                <td className="px-4 py-2.5">
                  <Link href={`/dashboard/trainees/${p.id}`} className="font-medium hover:underline">
                    {p.firstName} {p.lastName}
                  </Link>
                </td>
                <td className="px-4 py-2.5 font-mono text-xs">{p.tckn ? maskTckn(p.tckn) : p.foreignIdNo ? "Yabancı" : "-"}</td>
                <td className="px-4 py-2.5 text-xs tabular-nums">{formatPhone(p.phone ?? contact)}</td>
                <td className="px-4 py-2.5 text-xs">{p.neighborhood ?? "-"}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{Number(active)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex gap-3 text-sm">
        {page > 1 && <Link href={pageHref(page - 1)} className="text-primary hover:underline">Önceki sayfa</Link>}
        {more && <Link href={pageHref(page + 1)} className="text-primary hover:underline">Sonraki sayfa</Link>}
      </div>
    </>
  );
}
