import Link from "next/link";
import { Plus } from "lucide-react";
import { requireStaff } from "@/server/auth";
import { listTerms } from "@/server/panel/scope";
import { PageHeader } from "@/components/panel/page-header";
import { StatusPill } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { CopyTermForm, TermForm } from "./term-forms";

export const metadata = { title: "Dönemler" };

const local = (d: Date) => {
  const t = new Date(d.getTime() + 3 * 3600_000).toISOString();
  return t.slice(0, 16);
};
const show = (d: Date) => d.toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" });

export default async function TermsPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const user = await requireStaff(["admin", "manager"]);
  void user;
  const sp = await searchParams;
  const terms = await listTerms();
  const editing = terms.find((t) => t.id === Number(sp.edit));
  const now = new Date();

  return (
    <div className="max-w-6xl">
      <Link href="/dashboard/courses" className="text-sm text-muted-foreground hover:text-foreground">Kurslar ve gruplar</Link>
      <PageHeader
        title="Dönemler"
        description="Başvurular yalnız dönemin açılış ve kapanış zamanları arasında alınır."
        actions={
          editing && (
            <Link href="/dashboard/courses/terms" className={buttonVariants({ variant: "outline", size: "lg" })}>
              <Plus /> Yeni dönem
            </Link>
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="overflow-hidden rounded-2xl bg-card shadow-soft ring-1 ring-border/60">
          <table className="w-full text-sm">
            <thead className="border-b bg-limestone text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Dönem</th>
                <th className="px-4 py-2.5 font-medium">Başvuru</th>
                <th className="hidden px-4 py-2.5 font-medium md:table-cell">Dersler</th>
                <th className="px-4 py-2.5 font-medium">Durum</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {terms.map((t) => {
                const open = t.applyOpensAt <= now && now <= t.applyClosesAt;
                const past = now > t.applyClosesAt;
                return (
                  <tr key={t.id} className={editing?.id === t.id ? "bg-accent/50" : "hover:bg-limestone/60"}>
                    <td className="px-4 py-3">
                      <Link href={`?edit=${t.id}`} className="font-semibold hover:underline">{t.name}</Link>
                      <p className="text-xs text-muted-foreground">Kişi başı {t.maxCoursesPerPerson} kurs</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {show(t.applyOpensAt)}
                      <br />
                      {show(t.applyClosesAt)}
                    </td>
                    <td className="hidden px-4 py-3 text-xs md:table-cell">
                      {t.classesStart}
                      <br />
                      {t.classesEnd}
                    </td>
                    <td className="px-4 py-3">
                      {!t.active ? (
                        <StatusPill tone="closed">Gizli</StatusPill>
                      ) : open ? (
                        <StatusPill tone="open">Başvuru açık</StatusPill>
                      ) : past ? (
                        <StatusPill tone="closed">Kapandı</StatusPill>
                      ) : (
                        <StatusPill tone="soon">Açılacak</StatusPill>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="space-y-6">
          {user.role === "admin" ? (
          <section className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-5">
            <h2 className="mb-4 font-heading text-base font-semibold">{editing ? `Düzenle: ${editing.name}` : "Yeni dönem"}</h2>
            <TermForm
              key={editing?.id ?? "new"}
              term={
                editing && {
                  id: editing.id,
                  name: editing.name,
                  opens: local(editing.applyOpensAt),
                  closes: local(editing.applyClosesAt),
                  classesStart: editing.classesStart,
                  classesEnd: editing.classesEnd,
                  maxCoursesPerPerson: editing.maxCoursesPerPerson,
                  active: editing.active,
                }
              }
            />
          </section>
          ) : (
            <p className="rounded-xl border bg-muted/50 p-5 text-sm text-muted-foreground">
              Dönemler tüm müdürlükler için ortaktır; yeni dönem açmak ya da tarihleri değiştirmek için Bilgi İşlem ile görüşün.
            </p>
          )}
          <section className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-5">
            <h2 className="mb-1 font-heading text-base font-semibold">Önceki dönemi kopyala</h2>
            <p className="mb-4 text-sm text-muted-foreground">Yeni dönemi önceki dönemin gruplarıyla başlatın.</p>
            <CopyTermForm terms={terms.map((t) => ({ id: t.id, name: t.name }))} />
          </section>
        </div>
      </div>
    </div>
  );
}
