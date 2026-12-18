"use client";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { countSms, renderTemplate } from "@/domain/sms-text";
import { inputCls, textareaCls } from "../field";
import { cn } from "@/lib/utils";

type Tile = { icon: string; titleTr: string; titleKmr?: string; titleZza?: string };

/** Repeatable rows for the directorate page's service tiles; posted as parallel svc_* arrays. */
export function ServiceRows({ initial }: { initial: Tile[] }) {
  const [rows, setRows] = useState<Tile[]>(initial.length ? initial : [{ icon: "sparkles", titleTr: "" }]);
  const set = (i: number, k: keyof Tile, v: string) => setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1.5 text-sm font-medium">Hizmet kutucukları</legend>
      {rows.map((r, i) => (
        <div key={i} className="relative grid grid-cols-2 gap-2 rounded-lg border bg-muted/30 p-2.5 pr-10">
          <input name="svc_icon" value={r.icon} onChange={(e) => set(i, "icon", e.target.value)} className={inputCls} aria-label="Simge adı" placeholder="Simge, ör. music" />
          <input name="svc_titleTr" value={r.titleTr} onChange={(e) => set(i, "titleTr", e.target.value)} className={inputCls} aria-label="Başlık (Türkçe)" placeholder="Türkçe başlık" />
          <input name="svc_titleKmr" value={r.titleKmr ?? ""} onChange={(e) => set(i, "titleKmr", e.target.value)} className={inputCls} aria-label="Başlık (Kurmancî)" placeholder="Kurmancî" />
          <input name="svc_titleZza" value={r.titleZza ?? ""} onChange={(e) => set(i, "titleZza", e.target.value)} className={inputCls} aria-label="Başlık (Zazakî)" placeholder="Zazakî" />
          <button
            type="button"
            aria-label="Kutucuğu sil"
            onClick={() => setRows((x) => x.filter((_, j) => j !== i))}
            className="absolute top-2.5 right-1.5 grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => setRows((r) => [...r, { icon: "sparkles", titleTr: "" }])}
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-primary hover:bg-accent"
      >
        <Plus className="size-4" /> Kutucuk ekle
      </button>
      <p className="text-xs text-muted-foreground">Simge adları lucide.dev listesinden (ör. music, trophy, book-open).</p>
    </fieldset>
  );
}

const SAMPLE = {
  ad: "Ayşe", kurs: "Tasarım Atölyesi", gun: "Perşembe, Cuma", saat: "09.00-11.30", no: "26-482913", durum: "Asil",
  merkez: "Papatya Kadın Merkezi", merkez_tel: "0412 000 00 00", son_tarih: "14.01.2027", son_saat: "17:00",
  tarih: "16.01.2027", degisiklik: "iptal edildi", n: "3", sinir: "4", kod: "482913",
  belge_link: "kurs.ornek.bel.tr/tr/certificate/AB12CD34EF56", anket_link: "",
};

export function TemplateEditor({ name, defaultValue }: { name: string; defaultValue: string }) {
  const [v, setV] = useState(defaultValue);
  const c = countSms(renderTemplate(v, SAMPLE));
  return (
    <div className="space-y-2">
      <textarea name={name} value={v} onChange={(e) => setV(e.target.value)} rows={3} className={cn(textareaCls, "text-[0.95rem]")} aria-label="Şablon metni" />
      <div className="flex flex-wrap items-start justify-between gap-2 text-xs">
        <p className="max-w-xl rounded-lg bg-muted px-3 py-2 text-muted-foreground">
          <span className="font-medium text-foreground">Örnek: </span>
          {renderTemplate(v, SAMPLE)}
        </p>
        <p className="tabular-nums">
          {c.chars} karakter · <span className={cn("font-semibold", c.segments > 1 && "text-status-wait")}>{c.segments} SMS</span>
        </p>
      </div>
    </div>
  );
}
