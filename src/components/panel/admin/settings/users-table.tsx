"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Trash2, UserCheck, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusPill } from "@/components/status-badge";
import { bulkUsers, type UserBulkOp } from "@/app/(staff)/dashboard/(app)/settings/actions";
import { cn } from "@/lib/utils";

export type UserRow = {
  id: number;
  fullName: string;
  username: string;
  role: string;
  directorate: string;
  lastLogin: string;
  active: boolean;
  editable: boolean;
  self: boolean;
};

export function UsersTable({ rows, currentId }: { rows: UserRow[]; currentId?: string }) {
  const router = useRouter();
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();

  const selectable = rows.filter((r) => r.editable && !r.self);
  const allChecked = selectable.length > 0 && selectable.every((r) => sel.has(r.id));
  const chosen = rows.filter((r) => sel.has(r.id));
  const toggle = (id: number) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const run = (op: UserBulkOp) =>
    start(async () => {
      const res = await bulkUsers([...sel], op);
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
      setSel(new Set());
      setConfirmDelete(false);
      // A deleted user may be the one open in the editor; close it.
      if (op === "delete" && currentId && sel.has(Number(currentId))) router.push("/dashboard/settings?tab=users");
      router.refresh();
    });

  return (
    <>
      {sel.size > 0 && (
        <div
          role="toolbar"
          aria-label="Seçili kullanıcılar için işlemler"
          className="sticky top-14 z-20 mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-accent px-4 py-2.5 shadow-sm lg:top-2"
        >
          <span className="mr-2 text-sm font-semibold" aria-live="polite">{sel.size} kullanıcı seçildi</span>
          <Button size="sm" variant="outline" disabled={pending || !chosen.some((r) => !r.active)} onClick={() => run("activate")}>
            <UserCheck /> Aktif yap
          </Button>
          <Button size="sm" variant="outline" disabled={pending || !chosen.some((r) => r.active)} onClick={() => run("deactivate")}>
            <UserX /> Pasif yap
          </Button>
          <Button size="sm" variant="destructive" disabled={pending} onClick={() => setConfirmDelete(true)}>
            <Trash2 /> Sil
          </Button>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSel(new Set())}>Seçimi kaldır</Button>
        </div>
      )}

      <div role="region" aria-label="Kullanıcı listesi" tabIndex={0} className="relative overflow-x-auto rounded-2xl bg-card shadow-soft ring-1 ring-border/60 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/50 text-left">
            <tr>
              <th className="w-10 px-3 py-2.5">
                <input
                  type="checkbox"
                  aria-label="Tümünü seç"
                  checked={allChecked}
                  disabled={!selectable.length}
                  onChange={() => setSel(allChecked ? new Set() : new Set(selectable.map((r) => r.id)))}
                  className="size-4 accent-[var(--vine)]"
                />
              </th>
              <th className="px-4 py-2.5 font-semibold">Ad soyad</th>
              <th className="px-4 py-2.5 font-semibold">Rol</th>
              <th className="px-4 py-2.5 font-semibold">Müdürlük</th>
              <th className="px-4 py-2.5 font-semibold">Son giriş</th>
              <th className="px-4 py-2.5 font-semibold">Durum</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr
                key={u.id}
                className={cn("border-b last:border-0", sel.has(u.id) && "bg-accent/50", String(u.id) === currentId && "bg-accent/60")}
              >
                <td className="px-3 py-2.5">
                  {u.editable && !u.self ? (
                    <input type="checkbox" aria-label={`${u.fullName} seç`} checked={sel.has(u.id)} onChange={() => toggle(u.id)} className="size-4 accent-[var(--vine)]" />
                  ) : (
                    <span className="sr-only">{u.self ? "Kendi hesabınız seçilemez" : "Seçilemez"}</span>
                  )}
                </td>
                <td className="px-4 py-2.5">
                  {u.editable ? (
                    <Link href={`/dashboard/settings?tab=users&id=${u.id}`} className="font-medium hover:underline">{u.fullName}</Link>
                  ) : (
                    <span className="font-medium">{u.fullName}</span>
                  )}
                  {u.self && <span className="ml-1.5 text-xs text-muted-foreground">(siz)</span>}
                  <p className="text-xs text-muted-foreground">{u.username}</p>
                </td>
                <td className="px-4 py-2.5">{u.role}</td>
                <td className="px-4 py-2.5 text-muted-foreground">{u.directorate}</td>
                <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground">{u.lastLogin}</td>
                <td className="px-4 py-2.5"><StatusPill tone={u.active ? "open" : "closed"}>{u.active ? "Aktif" : "Pasif"}</StatusPill></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{sel.size} kullanıcıyı sil</DialogTitle>
            <DialogDescription>
              Hesaplar kalıcı olarak silinir ve açık oturumları kapanır. Geçmiş işlemleri işlem kaydında kalır. Geçici olarak durdurmak için silmek yerine pasif yapın.
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-48 space-y-1 overflow-y-auto rounded-lg bg-muted/60 p-3 text-sm">
            {chosen.map((r) => (
              <li key={r.id}>
                <span className="font-medium">{r.fullName}</span> <span className="text-muted-foreground">({r.username})</span>
              </li>
            ))}
          </ul>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>Vazgeç</Button>
            <Button variant="destructive" disabled={pending} onClick={() => run("delete")}>
              <Trash2 /> Kalıcı olarak sil
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
