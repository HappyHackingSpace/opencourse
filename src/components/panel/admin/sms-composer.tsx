"use client";
import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { CalendarClock, FlaskConical, Info, Send, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { countSms, renderTemplate } from "@/domain/sms-text";
import { createBatch, previewRecipients, sendTest } from "@/app/(staff)/dashboard/(app)/sms/actions";
import { Field, checkCls, inputCls, selectCls, textareaCls } from "./field";
import type { ActionResult } from "@/server/panel/result";
import { cn } from "@/lib/utils";

type Opt = { id: number; name: string; termId?: number };
type Tpl = { key: string; name: string; body: string };

const MODES = [
  { v: "group", label: "Grup" },
  { v: "course", label: "Kurs" },
  { v: "center", label: "Merkez" },
  { v: "status", label: "Duruma göre" },
  { v: "list", label: "Telefon listesi" },
] as const;
type Mode = (typeof MODES)[number]["v"] | "all";

const INSTRUCTOR_MODES: { v: Mode; label: string }[] = [
  { v: "group", label: "Grup" },
  { v: "course", label: "Kurs" },
  { v: "center", label: "Merkez" },
  { v: "all", label: "Tüm eğitmenler" },
];
const AUDIENCES = [
  { v: "trainees", label: "Kursiyerler ve başvuranlar" },
  { v: "instructors", label: "Eğitmenler" },
] as const;

const STATUSES = [
  { v: "active", label: "Tüm aktif başvurular" },
  { v: "enrolled", label: "Kesin kayıtlı" },
  { v: "invited", label: "Davet edildi" },
  { v: "waitlist", label: "Yedek" },
  { v: "pending", label: "Ön kayıt (kura)" },
];

const VARS = ["ad", "kurs", "merkez", "gun", "saat", "no", "merkez_tel"];

function useToast(state: ActionResult | null) {
  useEffect(() => {
    if (state) (state.ok ? toast.success : toast.error)(state.message);
  }, [state]);
}

export function SmsComposer({
  terms,
  groups,
  courses,
  centers,
  templates,
  threshold,
  needsApprovalRole,
  hasPhone,
  initialGroupId,
  sender,
}: {
  terms: Opt[];
  groups: Opt[];
  courses: Opt[];
  centers: Opt[];
  templates: Tpl[];
  threshold: number;
  needsApprovalRole: boolean;
  hasPhone: boolean;
  initialGroupId?: string;
  sender?: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [audience, setAudience] = useState<(typeof AUDIENCES)[number]["v"]>("trainees");
  const [mode, setMode] = useState<Mode>("group");
  const toInstructors = audience === "instructors";
  const modes: readonly { v: Mode; label: string }[] = toInstructors ? INSTRUCTOR_MODES : MODES;
  const initialTerm = groups.find((g) => String(g.id) === initialGroupId)?.termId;
  const [termId, setTermId] = useState<string>(String(initialTerm ?? terms[0]?.id ?? ""));
  const [body, setBody] = useState("");
  const [tplKey, setTplKey] = useState("");
  const [schedule, setSchedule] = useState(false);
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof previewRecipients>> | null>(null);
  const [loading, startPreview] = useTransition();
  const describe = (fd: FormData) => {
    const f = (list: Opt[], id: string | null) => list.find((x) => String(x.id) === id)?.name ?? "";
    const m = String(fd.get("mode") ?? mode);
    if (fd.get("audience") === "instructors") {
      if (m === "all") return "Tüm eğitmenler";
      const what = m === "group" ? f(groups, String(fd.get("groupId"))) : m === "course" ? f(courses, String(fd.get("courseId"))) : f(centers, String(fd.get("centerId")));
      return `Eğitmenler: ${what}`;
    }
    if (m === "group") return `Grup: ${f(groups, String(fd.get("groupId")))}`;
    if (m === "course") return `Kurs: ${f(courses, String(fd.get("courseId")))}`;
    if (m === "center") return `Merkez: ${f(centers, String(fd.get("centerId")))}`;
    if (m === "list") return "Telefon listesi";
    return `Durum: ${STATUSES.find((x) => x.v === fd.get("status"))?.label ?? ""}`;
  };
  const [targetDesc, setTargetDesc] = useState("");
  const [tested, testAction, testing] = useActionState(sendTest, null);
  useToast(tested);

  const refresh = () => {
    if (!formRef.current) return;
    const fd = new FormData(formRef.current);
    startPreview(async () => {
      setTargetDesc(describe(fd));
      setPreview(await previewRecipients(fd));
    });
  };
  // refresh reads the live form; it should rerun only when the recipient mode or term changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(refresh, [audience, mode, termId]);
  const [sent, sendAction, sending] = useActionState(
    async (prev: Awaited<ReturnType<typeof createBatch>> | null, fd: FormData) => {
      const r = await createBatch(prev, fd);
      if (r?.ok) {
        setBody("");
        setTplKey("");
        refresh();
      }
      return r;
    },
    null,
  );
  useToast(sent);

  const sms = useMemo(() => countSms(renderTemplate(body, preview?.sample ?? {})), [body, preview]);
  const filteredGroups = groups.filter((g) => !termId || String(g.termId) === termId);
  const count = preview?.count ?? 0;
  const willNeedApproval = needsApprovalRole && count > threshold;

  const insertVar = (v: string) => {
    const el = bodyRef.current;
    const token = `{${v}}`;
    if (!el) return setBody((b) => b + token);
    const s = el.selectionStart ?? body.length;
    const e = el.selectionEnd ?? body.length;
    const next = body.slice(0, s) + token + body.slice(e);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + token.length, s + token.length);
    });
  };

  return (
    <form ref={formRef} onChange={refresh} className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <input type="hidden" name="targetDesc" value={targetDesc} />
      <input type="hidden" name="templateKey" value={tplKey} />
      <div className="space-y-6">
        <section className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-5">
          <h2 className="mb-4 font-heading text-base font-semibold">Alıcılar</h2>
          <div role="radiogroup" aria-label="Kime gönderilecek" className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1 sm:w-fit">
            {AUDIENCES.map((a) => (
              <label
                key={a.v}
                className={cn(
                  "cursor-pointer rounded-lg px-3.5 py-2 text-center text-sm font-medium transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                  audience === a.v ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <input
                  type="radio"
                  name="audience"
                  value={a.v}
                  checked={audience === a.v}
                  onChange={() => {
                    setAudience(a.v);
                    if (a.v === "instructors" ? !INSTRUCTOR_MODES.some((m) => m.v === mode) : mode === "all") setMode("group");
                  }}
                  className="sr-only"
                />
                {a.label}
              </label>
            ))}
          </div>
          <div role="radiogroup" aria-label="Alıcı seçimi" className="mb-4 flex flex-wrap gap-1.5">
            {modes.map((m) => (
              <label
                key={m.v}
                className={cn(
                  "cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                  mode === m.v ? "border-basalt bg-basalt text-white" : "bg-background hover:bg-muted",
                )}
              >
                <input type="radio" name="mode" value={m.v} checked={mode === m.v} onChange={() => setMode(m.v)} className="sr-only" />
                {m.label}
              </label>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {mode !== "list" && mode !== "all" && (
              <Field label="Dönem" htmlFor="termId">
                <select id="termId" name="termId" className={selectCls} value={termId} onChange={(e) => setTermId(e.target.value)}>
                  <option value="">Tüm dönemler</option>
                  {terms.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </Field>
            )}
            {mode === "group" && (
              <Field label="Grup" htmlFor="groupId">
                <select id="groupId" name="groupId" className={selectCls} defaultValue={initialGroupId}>
                  {filteredGroups.map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </select>
              </Field>
            )}
            {mode === "course" && (
              <Field label="Kurs" htmlFor="courseId">
                <select id="courseId" name="courseId" className={selectCls}>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </Field>
            )}
            {mode === "center" && (
              <Field label="Merkez" htmlFor="centerId">
                <select id="centerId" name="centerId" className={selectCls}>
                  {centers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </Field>
            )}
            {mode !== "list" && !toInstructors && (
              <Field label="Başvuru durumu" htmlFor="status">
                <select id="status" name="status" className={selectCls} defaultValue="active">
                  {STATUSES.map((s) => (
                    <option key={s.v} value={s.v}>{s.label}</option>
                  ))}
                </select>
              </Field>
            )}
            {mode === "list" && (
              <Field
                label="Telefonlar"
                htmlFor="phones"
                className="sm:col-span-2"
                hint="Her satıra bir numara. Yalnız müdürlüğünüzde başvurusu olan numaralara gönderilir."
              >
                <textarea id="phones" name="phones" rows={4} className={textareaCls} placeholder={"0532 123 45 67\n0544 765 43 21"} />
              </Field>
            )}
          </div>
          {toInstructors ? (
            <p className="mt-4 text-xs text-muted-foreground">
              Telefonu kayıtlı eğitmenlere gider. Eğitmen telefonları Ayarlar &gt; Eğitmenler&apos;den düzenlenir.
            </p>
          ) : (
          <label className="mt-4 flex items-start gap-2.5 text-sm">
            <input type="checkbox" name="announcement" className={cn(checkCls, "mt-0.5")} />
            <span>
              Bu bir duyuru mesajı
              <span className="block text-xs text-muted-foreground">Duyuru SMS izni vermeyen kişiler çıkarılır. Ders değişikliği gibi bilgilendirmelerde işaretlemeyin.</span>
            </span>
          </label>
          )}
        </section>

        <section className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-heading text-base font-semibold">Mesaj</h2>
            <select
              aria-label="Şablon"
              className={cn(selectCls, "w-auto min-w-56")}
              value={tplKey}
              onChange={(e) => {
                setTplKey(e.target.value);
                const t = templates.find((x) => x.key === e.target.value);
                if (t) setBody(t.body);
              }}
            >
              <option value="">Şablon seçin (isteğe bağlı)</option>
              {templates.filter((t) => t.key !== "otp").map((t) => (
                <option key={t.key} value={t.key}>{t.name}</option>
              ))}
            </select>
          </div>
          <textarea
            ref={bodyRef}
            name="body"
            rows={5}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className={cn(textareaCls, "text-base")}
            placeholder="Mesajınızı yazın. Kişiye özel bilgi için aşağıdaki değişkenleri kullanın."
            aria-describedby="sms-counter"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5" aria-label="Değişken ekle">
              {VARS.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => insertVar(v)}
                  className="rounded-md border bg-muted/60 px-2 py-0.5 font-mono text-xs text-muted-foreground hover:border-primary hover:text-foreground"
                >
                  {`{${v}}`}
                </button>
              ))}
            </div>
            <p id="sms-counter" className="text-sm tabular-nums" aria-live="polite">
              <span className="font-semibold">{sms.chars}</span>
              <span className="text-muted-foreground"> karakter · </span>
              <span className={cn("font-semibold", sms.segments > 1 && "text-status-wait")}>{sms.segments} SMS</span>
            </p>
          </div>
          {sms.encoding === "ucs2" && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-status-wait">
              <Info className="size-3.5" /> Metinde standart dışı karakter var; SMS başına 70 karakter sayılır.
            </p>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            ş, ğ, ı, İ ve ç iki karakter sayılır. Tek SMS 160, birden fazlası 153 karakterlik parçalara bölünür.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t pt-4">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className={checkCls} checked={schedule} onChange={(e) => setSchedule(e.target.checked)} />
              İleri bir saate planla
            </label>
            {schedule && (
              <input type="datetime-local" name="scheduledAt" required className={cn(inputCls, "w-auto")} aria-label="Gönderim zamanı" />
            )}
          </div>
        </section>
      </div>

      <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start">
        <section className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-5">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-full bg-accent text-accent-foreground">
              <Users className="size-5" />
            </span>
            <div>
              <p className="font-heading text-2xl font-bold tabular-nums" aria-live="polite">
                {loading && !preview ? "…" : count}
              </p>
              <p className="text-sm text-muted-foreground">alıcı</p>
            </div>
          </div>
          {!!preview?.excludedNoConsent && (
            <p className="mt-3 text-xs text-muted-foreground">{preview.excludedNoConsent} kişi duyuru SMS izni vermediği için çıkarıldı.</p>
          )}
          {!!preview?.unmatchedPhones && (
            <p className="mt-1 text-xs text-status-wait">{preview.unmatchedPhones} numara müdürlüğünüzün kayıtlarında yok; bunlara gönderilmez.</p>
          )}
          {count > 0 && sms.segments > 0 && (
            <p className="mt-1 text-xs text-muted-foreground">Toplam yaklaşık {count * sms.segments} SMS kredisi.</p>
          )}
          {willNeedApproval && (
            <p className="mt-3 rounded-lg bg-status-wait-wash px-3 py-2 text-xs text-status-wait">
              {threshold} kişiden büyük gönderimler müdürlük yöneticisinin onayıyla gider.
            </p>
          )}
        </section>
        <section className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-5">
          <p className="mb-3 text-sm font-semibold">Önizleme</p>
          <div className="rounded-2xl rounded-tl-sm bg-muted px-4 py-3 text-[0.95rem] leading-relaxed whitespace-pre-wrap">
            {body ? renderTemplate(body, preview?.sample ?? {}) : <span className="text-muted-foreground">Mesaj burada ilk alıcıya göre görünür.</span>}
          </div>
          {sender && <p className="mt-2 text-xs text-muted-foreground">Gönderen: {sender}</p>}
        </section>
        <div className="grid gap-2">
          <Button
            type="submit"
            size="lg"
            className="h-11 text-base"
            formAction={sendAction}
            disabled={sending || !body.trim() || !count}
          >
            {schedule ? <CalendarClock /> : <Send />}
            {willNeedApproval ? "Onaya gönder" : schedule ? "Gönderimi planla" : `${count} kişiye gönder`}
          </Button>
          <Button type="submit" variant="outline" formAction={testAction} disabled={testing || !body.trim() || !hasPhone}>
            <FlaskConical /> Kendime deneme gönder
          </Button>
        </div>
      </aside>
    </form>
  );
}
