import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireStaff, scopeOf } from "@/server/auth";
import { maskPhoneLast4 } from "@/server/panel/admin-scope";
import { PageHeader } from "@/components/panel/page-header";
import { StatusPill, type Tone } from "@/components/status-badge";
import { ActionForm, SubmitButton } from "@/components/panel/admin/action-form";
import { rejectBatch } from "../actions";

export const metadata = { title: "Gönderim ayrıntısı" };

const MSG: Record<string, { label: string; tone: Tone }> = {
  queued: { label: "Bekliyor", tone: "soon" },
  sent: { label: "Gönderildi", tone: "open" },
  delivered: { label: "Teslim edildi", tone: "open" },
  failed: { label: "Hata", tone: "danger" },
  cancelled: { label: "İptal", tone: "closed" },
};

export default async function BatchPage({ params }: { params: Promise<{ batchId: string }> }) {
  const user = await requireStaff(["admin", "manager", "staff"]);
  const batch = await db.query.smsBatches.findFirst({ where: eq(schema.smsBatches.id, Number((await params).batchId)) });
  const scope = scopeOf(user);
  if (!batch || (scope !== null && batch.directorateId !== scope)) notFound();
  const messages = await db
    .select({ m: schema.smsMessages, first: schema.persons.firstName, last: schema.persons.lastName })
    .from(schema.smsMessages)
    .leftJoin(schema.persons, eq(schema.persons.id, schema.smsMessages.personId))
    .where(eq(schema.smsMessages.batchId, batch.id))
    .orderBy(asc(schema.smsMessages.id));
  const canCancel = (user.role === "manager" || user.role === "admin") && batch.status === "scheduled";

  return (
    <div>
      <Link href="/dashboard/sms" className="mb-3 inline-flex text-sm text-muted-foreground hover:text-foreground">SMS gönderimi</Link>
      <PageHeader
        title={batch.targetDesc}
        description={`${batch.recipientCount} alıcı · ${batch.createdAt.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" })}`}
        actions={
          canCancel ? (
            <ActionForm action={rejectBatch} confirm="Planlanan gönderim iptal edilsin mi?">
              <input type="hidden" name="batchId" value={batch.id} />
              <SubmitButton variant="destructive">Planlanan gönderimi iptal et</SubmitButton>
            </ActionForm>
          ) : undefined
        }
      />
      <div className="mb-6 max-w-xl rounded-2xl rounded-tl-sm bg-muted px-4 py-3 whitespace-pre-wrap">{batch.body}</div>
      <div role="region" aria-label="Alıcı listesi" tabIndex={0} className="relative overflow-x-auto rounded-2xl bg-card shadow-soft ring-1 ring-border/60 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/50 text-left">
            <tr>
              <th className="px-4 py-2.5 font-semibold">Alıcı</th>
              <th className="px-4 py-2.5 font-semibold">Telefon</th>
              <th className="px-4 py-2.5 font-semibold">Mesaj</th>
              <th className="px-4 py-2.5 text-right font-semibold">SMS</th>
              <th className="px-4 py-2.5 font-semibold">Durum</th>
            </tr>
          </thead>
          <tbody>
            {messages.map(({ m, first, last }) => (
              <tr key={m.id} className="border-b last:border-0">
                <td className="px-4 py-2.5 whitespace-nowrap">{first ? `${first} ${last}` : "-"}</td>
                <td className="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{maskPhoneLast4(m.phone)}</td>
                <td className="max-w-md px-4 py-2.5 text-muted-foreground">{m.body}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{m.segments}</td>
                <td className="px-4 py-2.5">
                  <StatusPill tone={MSG[m.status].tone}>{MSG[m.status].label}</StatusPill>
                  {m.error && <p className="mt-1 text-xs text-destructive">{m.error}</p>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
