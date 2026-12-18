"use client";
import { useState } from "react";
import { Award, CheckCheck, Printer } from "lucide-react";
import { ActionForm, SubmitButton } from "./action-form";
import { checkCls } from "./field";
import { StatusPill } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { issueCertificates, markCompleted, revokeCertificate } from "@/app/(staff)/dashboard/(app)/certificates/actions";

type Row = {
  enrollmentId: number;
  status: "active" | "completed" | "dropped" | "removed";
  name: string;
  certId: number | null;
  certNumber: string | null;
  verifyCode: string | null;
};

const LABEL = { active: "Devam ediyor", completed: "Tamamladı", dropped: "Bıraktı", removed: "Çıkarıldı" } as const;
const TONE = { active: "soon", completed: "open", dropped: "closed", removed: "danger" } as const;

export function CertTable({ groupId, rows, canRevoke }: { groupId: number; rows: Row[]; canRevoke: boolean }) {
  const active = rows.filter((r) => r.status === "active");
  const [sel, setSel] = useState<Set<number>>(new Set());
  const toggle = (id: number) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const awaiting = rows.filter((r) => r.status === "completed" && !r.certId).length;
  const issued = rows.filter((r) => r.certId).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <ActionForm action={markCompleted} onSuccess={() => setSel(new Set())}>
          <input type="hidden" name="groupId" value={groupId} />
          {[...sel].map((id) => (
            <input key={id} type="hidden" name="enrollmentId" value={id} />
          ))}
          <SubmitButton variant="outline">
            <CheckCheck /> Seçilenleri tamamladı işaretle{sel.size ? ` (${sel.size})` : ""}
          </SubmitButton>
        </ActionForm>
        <ActionForm action={issueCertificates} className="flex items-center gap-3">
          <input type="hidden" name="groupId" value={groupId} />
          <SubmitButton>
            <Award /> Belge üret{awaiting ? ` (${awaiting})` : ""}
          </SubmitButton>
          <label className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <input type="checkbox" name="notify" className={checkCls} /> Belge bağlantısını SMS ile gönder
          </label>
        </ActionForm>
        {issued > 0 && (
          <Button variant="outline" className="ml-auto" render={<a href={`/dashboard/print/group/${groupId}`} target="_blank" rel="noreferrer" />}>
            <Printer /> Tüm belgeleri yazdır ({issued})
          </Button>
        )}
      </div>

      <div role="region" aria-label="Belge listesi" tabIndex={0} className="relative overflow-x-auto rounded-2xl bg-card shadow-soft ring-1 ring-border/60 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/50 text-left">
            <tr>
              <th scope="col" className="w-10 px-4 py-2.5">
                <input
                  type="checkbox"
                  aria-label="Devam eden tüm kursiyerleri seç"
                  className={checkCls}
                  disabled={!active.length}
                  checked={active.length > 0 && sel.size === active.length}
                  onChange={(e) => setSel(e.target.checked ? new Set(active.map((r) => r.enrollmentId)) : new Set())}
                />
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold">Kursiyer</th>
              <th scope="col" className="px-4 py-2.5 font-semibold">Durum</th>
              <th scope="col" className="px-4 py-2.5 font-semibold">Belge no</th>
              <th scope="col" className="px-4 py-2.5 font-semibold">Doğrulama kodu</th>
              <th scope="col" className="px-4 py-2.5"><span className="sr-only">İşlemler</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.enrollmentId} className="border-b last:border-0">
                <td className="px-4 py-2.5">
                  {r.status === "active" && (
                    <input
                      type="checkbox"
                      aria-label={`${r.name} seç`}
                      className={checkCls}
                      checked={sel.has(r.enrollmentId)}
                      onChange={() => toggle(r.enrollmentId)}
                    />
                  )}
                </td>
                <td className="px-4 py-2.5 font-medium">{r.name}</td>
                <td className="px-4 py-2.5"><StatusPill tone={TONE[r.status]}>{LABEL[r.status]}</StatusPill></td>
                <td className="px-4 py-2.5 tabular-nums">{r.certNumber ?? <span className="text-muted-foreground">-</span>}</td>
                <td className="px-4 py-2.5 font-mono text-xs">{r.verifyCode ?? ""}</td>
                <td className="px-4 py-2.5 text-right whitespace-nowrap">
                  {r.certId && (
                    <div className="flex justify-end gap-1.5">
                      <Button size="sm" variant="ghost" render={<a href={`/dashboard/print/certificate/${r.certId}`} target="_blank" rel="noreferrer" />}>
                        <Printer /> Yazdır
                      </Button>
                      {canRevoke && (
                        <ActionForm action={revokeCertificate} confirm="Belge iptal edilsin mi? Doğrulama kodu geçersiz olur.">
                          <input type="hidden" name="certId" value={r.certId} />
                          <SubmitButton size="sm" variant="ghost">İptal et</SubmitButton>
                        </ActionForm>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
