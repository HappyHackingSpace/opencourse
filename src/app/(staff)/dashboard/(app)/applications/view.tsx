"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Download, Dices, MessageSquare, Search, UserPlus, X } from "lucide-react";
import type { ApplicationStatus } from "@/db/schema";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusPill, APP_TONE, GROUP_TONE } from "@/components/status-badge";
import { DeskForm } from "@/components/panel/ops/desk-form";
import { OccupancyBar } from "@/components/panel/ops/stat";
import { inputCls } from "@/components/panel/ops/form";
import type { DeskGroup } from "@/server/panel/desk";
import { bulkAction, lotteryAction, type BulkOp } from "./actions";
import { cn } from "@/lib/utils";

const STATUS_TR: Record<ApplicationStatus, string> = {
  pending: "Ön kayıt",
  principal: "Asil",
  waitlist: "Yedek",
  invited: "Davet edildi",
  enrolled: "Kesin kayıt",
  cancelled: "İptal",
  rejected: "Red",
};
const STATE_TR = { open: "Yer var", waitlist: "Yedek liste", closed: "Kapalı", soon: "Yakında" } as const;

type Row = {
  id: number;
  personId: number;
  number: string;
  name: string;
  tc: string;
  phone: string;
  phoneVerified: boolean;
  channel: "online" | "desk";
  status: ApplicationStatus;
  queueNo: number | null;
  createdAt: string;
  inviteExpiresAt: string | null;
  cancelReason: string | null;
  group: string;
};
type G = {
  id: number;
  label: string;
  schedule: string;
  state: "open" | "waitlist" | "closed" | "soon";
  seats: number;
  capacity: number;
  waitlist: number;
  pending: number;
  lottery: boolean;
  lotteryDrawnAt: string | null;
  closesAt: string;
};

const dt = (s: string | null) =>
  s ? new Date(s).toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" }) : "";

export function ApplicationsView(props: {
  terms: { id: number; name: string }[];
  termId?: number;
  groups: G[];
  selectedId: number | null;
  showAll: boolean;
  filters: { status: string; channel: string; from: string; to: string; q: string };
  rows: Row[];
  cancelReasons: string[];
  desk: { groups: DeskGroup[]; neighborhoods: string[] };
}) {
  const { groups, rows, selectedId, showAll } = props;
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [pending, start] = useTransition();
  const [deskOpen, setDeskOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [lotteryOpen, setLotteryOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [q, setQ] = useState(props.filters.q);
  const group = groups.find((g) => g.id === selectedId);
  const [now] = useState(() => Date.now());

  const nav = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    setSel(new Set());
    router.push(`${path}?${p.toString()}`);
  };

  const allChecked = rows.length > 0 && rows.every((r) => sel.has(r.id));
  const toggle = (id: number) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const run = (op: BulkOp, r?: string) =>
    start(async () => {
      const res = await bulkAction([...sel], op, r);
      if (res.error) toast.error(res.error);
      else toast.success(res.ok);
      setSel(new Set());
      setCancelOpen(false);
      router.refresh();
    });

  const selectedRows = useMemo(() => rows.filter((r) => sel.has(r.id)), [rows, sel]);
  const can = {
    principal: selectedRows.some((r) => r.status === "waitlist" || r.status === "pending"),
    invite: selectedRows.some((r) => r.status === "principal" || r.status === "invited"),
    enroll: selectedRows.some((r) => r.status === "principal" || r.status === "invited"),
    cancel: selectedRows.some((r) => !["cancelled", "rejected"].includes(r.status)),
  };

  const exportHref = `/dashboard/applications/export?${sp.toString()}${!sp.get("group") && selectedId ? `&group=${selectedId}` : ""}`;
  const lotteryReady = group?.lottery && !group.lotteryDrawnAt;
  const windowClosed = group ? new Date(group.closesAt).getTime() < now : false;

  return (
    <>
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <h1 className="font-heading text-2xl font-bold tracking-tight">Başvurular</h1>
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Dönem"
            value={props.termId ?? ""}
            onChange={(e) => nav({ term: e.target.value, group: null })}
            className={cn(inputCls, "h-10 w-auto")}
          >
            {props.terms.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <select
            aria-label="Grup"
            value={showAll ? "tumu" : (selectedId ?? "")}
            onChange={(e) => nav({ group: e.target.value })}
            className={cn(inputCls, "h-10 w-auto min-w-72 max-w-full")}
          >
            <option value="tumu">Tüm gruplar</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {group && (
        <div className="mb-4 grid gap-4 rounded-2xl bg-card shadow-soft ring-1 ring-border/60 px-5 py-4 md:grid-cols-[1fr_16rem_auto] md:items-center">
          <div>
            <p className="font-semibold">{group.label}</p>
            <p className="text-sm text-muted-foreground">
              {group.schedule}
              {group.lottery ? (group.lotteryDrawnAt ? `, kura çekildi ${dt(group.lotteryDrawnAt)}` : ", kura ile yerleştirme") : ", başvuru sırasıyla yerleştirme"}
            </p>
          </div>
          {group.capacity ? <OccupancyBar seats={group.seats} capacity={group.capacity} waitlist={group.waitlist} /> : <span />}
          <StatusPill tone={GROUP_TONE[group.state]} className="justify-self-start md:justify-self-end">{STATE_TR[group.state]}</StatusPill>
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-2">
        <Button size="lg" className="h-10" onClick={() => setDeskOpen(true)}>
          <UserPlus /> Masadan kayıt
        </Button>
        {group?.lottery && (
          <Button variant="outline" size="lg" className="h-10" disabled={!lotteryReady} onClick={() => setLotteryOpen(true)}>
            <Dices /> {group.lotteryDrawnAt ? "Kura çekildi" : "Kura çek"}
          </Button>
        )}
        <Link
          href={`/dashboard/sms${selectedId && !showAll ? `?group=${selectedId}` : ""}`}
          className={buttonVariants({ variant: "outline", size: "lg", className: "h-10" })}
        >
          <MessageSquare /> SMS gönder
        </Link>
        <a href={exportHref} className={buttonVariants({ variant: "outline", size: "lg", className: "h-10" })}>
          <Download /> Excel&apos;e aktar
        </a>
      </div>

      <form
        className="mb-3 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          nav({ q: q || null });
        }}
      >
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            aria-label="Ara"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Ad, TC, telefon ya da başvuru no"
            className={cn(inputCls, "pl-8")}
          />
        </div>
        <select aria-label="Durum" value={props.filters.status} onChange={(e) => nav({ status: e.target.value || null })} className={cn(inputCls, "w-auto")}>
          <option value="">Tüm durumlar</option>
          {Object.entries(STATUS_TR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select aria-label="Kanal" value={props.filters.channel} onChange={(e) => nav({ channel: e.target.value || null })} className={cn(inputCls, "w-auto")}>
          <option value="">Tüm kanallar</option>
          <option value="online">Online</option>
          <option value="desk">Masa</option>
        </select>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          Başlangıç
          <input type="date" value={props.filters.from} onChange={(e) => nav({ from: e.target.value || null })} className={cn(inputCls, "w-auto")} />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          Bitiş
          <input type="date" value={props.filters.to} onChange={(e) => nav({ to: e.target.value || null })} className={cn(inputCls, "w-auto")} />
        </label>
        {(props.filters.q || props.filters.status || props.filters.channel || props.filters.from || props.filters.to) && (
          <Button type="button" variant="ghost" onClick={() => { setQ(""); nav({ q: null, status: null, channel: null, from: null, to: null }); }}>
            <X /> Temizle
          </Button>
        )}
      </form>

      {sel.size > 0 && (
        <div className="sticky top-14 z-20 mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-accent px-4 py-2.5 shadow-sm lg:top-2">
          <span className="mr-2 text-sm font-semibold">{sel.size} başvuru seçildi</span>
          <Button size="sm" variant="outline" disabled={pending || !can.principal} onClick={() => run("principal")}>Asil yap</Button>
          <Button size="sm" variant="outline" disabled={pending || !can.invite} onClick={() => run("invite")}>Davet gönder</Button>
          <Button size="sm" disabled={pending || !can.enroll} onClick={() => run("enroll")}>Kesin kayıt</Button>
          <Button size="sm" variant="destructive" disabled={pending || !can.cancel} onClick={() => setCancelOpen(true)}>İptal</Button>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSel(new Set())}>Seçimi kaldır</Button>
        </div>
      )}

      <div role="region" aria-label="Başvuru listesi" tabIndex={0} className="relative overflow-x-auto rounded-2xl bg-card shadow-soft ring-1 ring-border/60 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="border-b bg-limestone text-left text-xs text-muted-foreground">
            <tr>
              <th className="w-10 px-3 py-2.5">
                <input
                  type="checkbox"
                  aria-label="Tümünü seç"
                  checked={allChecked}
                  onChange={() => setSel(allChecked ? new Set() : new Set(rows.map((r) => r.id)))}
                  className="size-4 accent-[var(--vine)]"
                />
              </th>
              <th className="px-3 py-2.5 font-medium">No</th>
              <th className="px-3 py-2.5 font-medium">Ad soyad</th>
              {showAll && <th className="px-3 py-2.5 font-medium">Grup</th>}
              <th className="px-3 py-2.5 font-medium">Telefon</th>
              <th className="px-3 py-2.5 font-medium">Kanal</th>
              <th className="px-3 py-2.5 font-medium">Durum</th>
              <th className="px-3 py-2.5 font-medium">Başvuru</th>
              <th className="px-3 py-2.5 font-medium">Davet son</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-12 text-center text-sm text-muted-foreground">
                  Bu seçimde başvuru yok. Masaya gelen vatandaşı “Masadan kayıt” ile ekleyebilirsiniz.
                </td>
              </tr>
            )}
            {rows.map((r) => {
              const expSoon = r.inviteExpiresAt && new Date(r.inviteExpiresAt).getTime() - now < 24 * 3600_000;
              return (
                <tr key={r.id} className={cn("hover:bg-limestone/60", sel.has(r.id) && "bg-accent/50", r.status === "cancelled" && "text-muted-foreground")}>
                  <td className="px-3 py-2.5">
                    <input type="checkbox" aria-label={`${r.name} seç`} checked={sel.has(r.id)} onChange={() => toggle(r.id)} className="size-4 accent-[var(--vine)]" />
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs">{r.number}</td>
                  <td className="px-3 py-2.5">
                    <Link href={`/dashboard/trainees/${r.personId}`} className="font-medium hover:underline">{r.name}</Link>
                    <span className="block font-mono text-[0.7rem] text-muted-foreground">{r.tc}</span>
                  </td>
                  {showAll && <td className="max-w-56 truncate px-3 py-2.5 text-xs">{r.group}</td>}
                  <td className="px-3 py-2.5 text-xs tabular-nums whitespace-nowrap">
                    {r.phone}
                    {!r.phoneVerified && <span className="block text-[0.7rem] text-status-wait">doğrulanmadı</span>}
                  </td>
                  <td className="px-3 py-2.5 text-xs">{r.channel === "desk" ? "Masa" : "Online"}</td>
                  <td className="px-3 py-2.5">
                    <StatusPill tone={APP_TONE[r.status]}>
                      {STATUS_TR[r.status]}
                      {r.status === "waitlist" && r.queueNo ? ` ${r.queueNo}` : ""}
                    </StatusPill>
                    {r.cancelReason && <span className="mt-0.5 block text-[0.7rem]">{r.cancelReason}</span>}
                  </td>
                  <td className="px-3 py-2.5 text-xs tabular-nums whitespace-nowrap">{dt(r.createdAt)}</td>
                  <td className={cn("px-3 py-2.5 text-xs tabular-nums whitespace-nowrap", expSoon && r.status === "invited" && "font-semibold text-status-wait")}>
                    {r.status === "invited" ? dt(r.inviteExpiresAt) : ""}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        {rows.length} başvuru. Bir kayıt iptal edilince sıradaki yedeğe SMS kendiliğinden gider.
      </p>

      <Sheet open={deskOpen} onOpenChange={setDeskOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto data-[side=right]:sm:max-w-lg">
          <SheetHeader className="border-b">
            <SheetTitle className="font-heading text-lg">Masadan kayıt</SheetTitle>
            <SheetDescription>Kayıt online başvuruyla aynı kurallardan geçer.</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            <DeskForm
              groups={props.desk.groups}
              neighborhoods={props.desk.neighborhoods}
              defaultGroupId={selectedId ?? undefined}
              compact
              onDone={() => router.refresh()}
            />
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{sel.size} başvuruyu iptal et</DialogTitle>
            <DialogDescription>Boşalan yer sıradaki yedeğe geçer ve ona SMS gider. Kişiye iptal SMS&apos;i gönderilir.</DialogDescription>
          </DialogHeader>
          <fieldset className="grid gap-1.5">
            <legend className="mb-1.5 text-sm font-medium">Gerekçe</legend>
            {props.cancelReasons.map((r) => (
              <label key={r} className="flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm has-checked:border-primary has-checked:bg-accent">
                <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="accent-[var(--vine)]" />
                {r}
              </label>
            ))}
          </fieldset>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)}>Vazgeç</Button>
            <Button variant="destructive" disabled={!reason || pending} onClick={() => run("cancel", reason)}>İptal et</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={lotteryOpen} onOpenChange={setLotteryOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Kura çek</DialogTitle>
            <DialogDescription>
              Kura bu grup için yalnız bir kez çekilir ve geri alınamaz. Çekilme zamanı ve çeken kişi kayda geçer. Kazananlara kesin kayıt daveti SMS ile gider, diğerleri kura sırasıyla yedek olur.
            </DialogDescription>
          </DialogHeader>
          {group && (
            <p className="rounded-lg bg-limestone px-3 py-2 text-sm">
              {group.pending} ön kayıt, {group.capacity} kişilik kontenjan.
              {!windowClosed && " Başvuru süresi henüz bitmedi; kura bitince çekilebilir."}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setLotteryOpen(false)}>Vazgeç</Button>
            <Button
              disabled={pending || !windowClosed}
              onClick={() =>
                start(async () => {
                  const r = await lotteryAction(group!.id);
                  if (r.error) toast.error(r.error);
                  else toast.success(r.ok);
                  setLotteryOpen(false);
                  router.refresh();
                })
              }
            >
              <Dices /> Kurayı çek
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
