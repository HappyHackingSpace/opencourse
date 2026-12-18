import Link from "next/link";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireStaff, scopeOf } from "@/server/auth";
import { groupTitle, scopedGroups } from "@/server/panel/admin-scope";
import { batchesFor, templatesFor } from "@/server/panel/sms-batches";
import { getSettings } from "@/lib/site";
import { PageHeader } from "@/components/panel/page-header";
import { SmsComposer } from "@/components/panel/admin/sms-composer";
import { ActionForm, SubmitButton } from "@/components/panel/admin/action-form";
import { EmptyState } from "@/components/panel/admin/field";
import { StatusPill, type Tone } from "@/components/status-badge";
import { approveBatch, rejectBatch } from "./actions";

export const metadata = { title: "SMS gönderimi" };

const BATCH: Record<string, { label: string; tone: Tone }> = {
  awaiting_approval: { label: "Onay bekliyor", tone: "wait" },
  scheduled: { label: "Planlandı", tone: "soon" },
  sent: { label: "Gönderildi", tone: "open" },
  rejected: { label: "İptal", tone: "closed" },
};

const dt = (d: Date | null) =>
  d ? d.toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" }) : "";

export default async function SmsPage({ searchParams }: { searchParams: Promise<{ group?: string }> }) {
  const { group: grup } = await searchParams;
  const user = await requireStaff(["admin", "manager", "staff"]);
  const scope = scopeOf(user);
  const [groups, templates, batches, settings, terms, centers] = await Promise.all([
    scopedGroups(user),
    templatesFor(user.directorateId),
    batchesFor(user),
    getSettings(),
    db.select().from(schema.terms).orderBy(schema.terms.classesStart),
    db.select().from(schema.centers).where(scope !== null ? eq(schema.centers.directorateId, scope) : undefined),
  ]);
  const courses = [...new Map(groups.map((g) => [g.courseId, { id: g.courseId, name: g.courseName }])).values()];
  const pending = batches.filter((b) => b.status === "awaiting_approval");
  const canApprove = user.role === "manager" || user.role === "admin";

  return (
    <div>
      <PageHeader title="SMS gönderimi" description="Kursiyerlere, başvuranlara ve eğitmenlere toplu ya da planlı SMS gönderin." />

      {pending.length > 0 && (
        <section className="mb-6 rounded-xl border border-status-wait/30 bg-status-wait-wash/50 p-5">
          <h2 className="font-heading text-base font-semibold">Onay bekleyen gönderimler</h2>
          <ul className="mt-3 divide-y rounded-lg border bg-card">
            {pending.map((b) => (
              <li key={b.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{b.targetDesc} · {b.recipientCount} alıcı</p>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{b.body}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {b.creator} · {dt(b.createdAt)}
                    {b.scheduledAt ? ` · planlanan ${dt(b.scheduledAt)}` : ""}
                  </p>
                </div>
                {canApprove ? (
                  <div className="flex gap-2">
                    <ActionForm action={approveBatch} confirm={`${b.recipientCount} kişiye SMS gönderimi onaylansın mı?`}>
                      <input type="hidden" name="batchId" value={b.id} />
                      <SubmitButton>Onayla ve gönder</SubmitButton>
                    </ActionForm>
                    <ActionForm action={rejectBatch}>
                      <input type="hidden" name="batchId" value={b.id} />
                      <SubmitButton variant="outline">Reddet</SubmitButton>
                    </ActionForm>
                  </div>
                ) : (
                  <StatusPill tone="wait">Yönetici onayı bekleniyor</StatusPill>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <SmsComposer
        terms={[...terms].sort((a, b) => Number(b.active) - Number(a.active)).map((t) => ({ id: t.id, name: t.name }))}
        groups={groups.filter((g) => g.centerId).map((g) => ({ id: g.id, name: groupTitle(g), termId: g.termId }))}
        courses={courses}
        centers={centers.map((c) => ({ id: c.id, name: c.name }))}
        templates={templates.map((t) => ({ key: t.key, name: t.name, body: t.body }))}
        threshold={settings.bulkSmsApprovalThreshold}
        needsApprovalRole={user.role === "staff"}
        hasPhone={!!user.phone}
        initialGroupId={grup && groups.some((g) => String(g.id) === grup) ? grup : undefined}
        sender={process.env.TTMESAJ_ORIGINATOR ?? ""}
      />

      <section className="mt-10">
        <h2 className="mb-3 font-heading text-lg font-semibold">Gönderim raporu</h2>
        {!batches.length ? (
          <EmptyState title="Henüz toplu gönderim yok" text="Gönderdiğiniz SMS'lerin teslim durumu burada görünür." />
        ) : (
          <div role="region" aria-label="SMS gönderimleri" tabIndex={0} className="relative overflow-x-auto rounded-2xl bg-card shadow-soft ring-1 ring-border/60 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/50 text-left">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Hedef</th>
                  <th className="px-4 py-2.5 font-semibold">Zaman</th>
                  <th className="px-4 py-2.5 font-semibold">Durum</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Teslim</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Bekleyen</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Hatalı</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => (
                  <tr key={b.id} className="border-b last:border-0 hover:bg-muted/40">
                    <td className="px-4 py-2.5">
                      <Link href={`/dashboard/sms/${b.id}`} className="font-medium hover:underline">{b.targetDesc}</Link>
                      <p className="max-w-md truncate text-xs text-muted-foreground">{b.body}</p>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground">{dt(b.scheduledAt ?? b.createdAt)}</td>
                    <td className="px-4 py-2.5"><StatusPill tone={BATCH[b.status].tone}>{BATCH[b.status].label}</StatusPill></td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{(b.counts.delivered ?? 0) + (b.counts.sent ?? 0)} / {b.recipientCount}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{b.counts.queued ?? 0}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{b.counts.failed ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
