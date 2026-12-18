"use client";
import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { CheckCircle2, CircleAlert, Loader2, Search, ShieldCheck, UserRoundCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/status-badge";
import { Field, SubmitButton, inputCls, keepValuesOnSubmit } from "./form";
import { deskRegister, deskSendCode, deskVerifyCode, lookupPerson, type DeskResult } from "@/app/(staff)/dashboard/(app)/desk/actions";
import type { DeskGroup } from "@/server/panel/desk";
import { cn } from "@/lib/utils";
import { FILE_ACCEPT, MAX_FILES, acceptFiles, sizeText } from "@/lib/documents";

const STATE_TR = { open: "Yer var", waitlist: "Yedek liste", closed: "Kapalı", soon: "Yakında" } as const;
const TONE = { open: "open", waitlist: "wait", closed: "closed", soon: "soon" } as const;

function ageNow(birth: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth)) return null;
  const [y, m, d] = birth.split("-").map(Number);
  const now = new Date();
  let a = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) a--;
  return a;
}

function YesNo({ name, legend }: { name: string; legend: string }) {
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="flex gap-2">
        {[
          ["yes", "Onay veriyor"],
          ["no", "Onay vermiyor"],
        ].map(([v, l]) => (
          <label key={v} className="flex-1 cursor-pointer">
            <input type="radio" name={name} value={v} required defaultChecked={v === "no"} className="peer sr-only" />
            <span className="flex h-9 items-center justify-center rounded-lg border text-sm transition-colors peer-checked:border-primary peer-checked:bg-accent peer-checked:font-semibold peer-checked:text-accent-foreground peer-focus-visible:ring-3 peer-focus-visible:ring-ring/40">
              {l}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type Props = {
  groups: DeskGroup[];
  neighborhoods: string[];
  defaultGroupId?: number;
  compact?: boolean;
  onDone?: () => void;
};

/** Remounting on "Yeni kayıt" clears both the form and the action state. */
export function DeskForm(props: Props) {
  const [n, setN] = useState(0);
  return <DeskFormInner key={n} {...props} onReset={() => setN((x) => x + 1)} />;
}

function DeskFormInner({ groups, neighborhoods, defaultGroupId, compact = false, onDone, onReset }: Props & { onReset: () => void }) {
  const [result, action, submitting] = useActionState(deskRegister, null as DeskResult | null);
  const [noTc, setNoTc] = useState(false);
  const [groupId, setGroupId] = useState<number | "">(defaultGroupId ?? "");
  const [birth, setBirth] = useState("");
  const [vals, setVals] = useState<Record<string, string>>({});
  const [lookupNote, setLookupNote] = useState<string | null>(null);
  const [looking, startLookup] = useTransition();
  const [codeState, setCodeState] = useState<{ phone: string; sent: boolean; verified: boolean; devCode?: string }>({ phone: "", sent: false, verified: false });
  const [code, setCode] = useState("");
  const [busy, startBusy] = useTransition();
  const [fileNote, setFileNote] = useState<string | null>(null);

  const age = ageNow(birth);
  const minor = age != null && age < 18;
  const group = useMemo(() => groups.find((g) => g.id === groupId), [groups, groupId]);
  const set = (k: string, v: string) => setVals((p) => ({ ...p, [k]: v }));
  const contactPhone = minor ? vals.guardianPhone ?? "" : vals.phone ?? "";

  useEffect(() => {
    if (result?.ok) {
      toast.success(`${result.name}: ${result.status}${result.queueNo ? ` ${result.queueNo}` : ""}`);
      onDone?.();
    }
  }, [result, onDone]);

  const doLookup = () => {
    const id = (vals.idNo ?? "").trim();
    if (!id) return;
    startLookup(async () => {
      const r = await lookupPerson(id, noTc);
      if (!r.found) {
        setLookupNote("Kayıtlı kişi bulunamadı; bilgileri girin.");
        return;
      }
      const p = r.person;
      setVals((v) => ({
        ...v,
        firstName: p.firstName,
        lastName: p.lastName,
        phone: p.phone ?? "",
        neighborhood: p.neighborhood ?? "",
        address: p.address ?? "",
        email: p.email ?? "",
        gender: p.gender ?? "",
        guardianFirstName: r.guardian?.firstName ?? v.guardianFirstName ?? "",
        guardianLastName: r.guardian?.lastName ?? v.guardianLastName ?? "",
        guardianPhone: r.guardian?.phone ?? v.guardianPhone ?? "",
        relation: r.guardian?.relation ?? v.relation ?? "",
      }));
      setBirth(p.birthDate ?? "");
      setLookupNote(`Kayıtlı kişi: bilgiler getirildi. Bu dönem ${r.activeApplications} etkin başvurusu var.`);
    });
  };

  if (result?.ok) {
    return (
      <div className="space-y-5">
        <div className="rounded-xl border border-status-open/30 bg-status-open-wash/60 p-5">
          <CheckCircle2 className="mb-2 size-6 text-status-open" />
          <p className="font-heading text-lg font-bold">{result.name}</p>
          <p className="text-sm text-muted-foreground">{result.group}</p>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-muted-foreground">Başvuru no</dt>
              <dd className="font-mono text-base font-semibold">{result.number}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Durum</dt>
              <dd className="font-semibold">
                {result.status}
                {result.queueNo ? ` ${result.queueNo}` : ""}
              </dd>
            </div>
          </dl>
          {!result.phoneVerified && <p className="mt-3 text-xs text-status-wait">Telefon doğrulanmadı; kayıtta öyle görünür.</p>}
          <p className="mt-3 text-xs text-muted-foreground">Bilgilendirme SMS’i gönderildi.</p>
        </div>
        <Button size="lg" className="h-10 w-full" onClick={onReset}>
          Yeni kayıt
        </Button>
      </div>
    );
  }

  return (
    <form method="post" onSubmit={keepValuesOnSubmit(action)} className="space-y-5">
      {result && !result.ok && (
        <div role="alert" className="rounded-xl border border-destructive/30 bg-red-50 p-4 text-sm">
          <p className="mb-1.5 flex items-center gap-2 font-semibold text-destructive">
            <CircleAlert className="size-4" /> Kayıt yapılamadı
          </p>
          <ul className="list-disc space-y-0.5 pl-5 text-red-900">
            {result.errors.map((e) => <li key={e}>{e}</li>)}
          </ul>
          {result.suggestions.length > 0 && (
            <div className="mt-3">
              <p className="mb-1.5 font-medium">Uygun gruplar</p>
              <div className="flex flex-wrap gap-1.5">
                {result.suggestions.map((s) => (
                  <button type="button" key={s.id} onClick={() => setGroupId(s.id)} className="rounded-full border bg-card px-3 py-1 text-xs font-medium hover:border-primary">
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <Field label="Grup" htmlFor="groupId">
        <select id="groupId" name="groupId" required value={groupId} onChange={(e) => setGroupId(Number(e.target.value) || "")} className={inputCls}>
          <option value="">Grup seçin</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id} disabled={g.state === "closed"}>
              {g.label} ({g.lottery ? "kura" : g.state === "open" ? `${g.capacity - g.seats} yer` : STATE_TR[g.state]})
            </option>
          ))}
        </select>
      </Field>
      {group && (
        <div className="-mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <StatusPill tone={group.lottery ? "grape" : TONE[group.state]}>{group.lottery ? "Kura bekliyor" : STATE_TR[group.state]}</StatusPill>
          <span>{group.schedule}</span>
          {group.age && <span>{group.age} yaş</span>}
          {group.gender !== "mixed" && <span>{group.gender === "K" ? "Kadın" : "Erkek"}</span>}
          <span>
            {group.seats}/{group.capacity} dolu{group.waitlist ? `, ${group.waitlist} yedek` : ""}
          </span>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-end gap-2">
          <Field label={noTc ? "Yabancı kimlik / pasaport no" : "TC kimlik no"} htmlFor="idNo" className="flex-1">
            <input
              id="idNo"
              name={noTc ? "foreignIdNo" : "tckn"}
              inputMode={noTc ? "text" : "numeric"}
              maxLength={noTc ? 30 : 11}
              required
              value={vals.idNo ?? ""}
              onChange={(e) => set("idNo", e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  doLookup();
                }
              }}
              className={cn(inputCls, "font-mono tracking-wider")}
            />
          </Field>
          <Button type="button" variant="outline" size="lg" className="h-9" onClick={doLookup} disabled={looking}>
            {looking ? <Loader2 className="animate-spin" /> : <Search />} Getir
          </Button>
        </div>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" name="noTc" checked={noTc} onChange={(e) => setNoTc(e.target.checked)} className="size-3.5 accent-[var(--vine)]" />
          TC kimlik numarası yok (yabancı uyruklu)
        </label>
        {lookupNote && (
          <p className="flex items-center gap-1.5 text-xs text-primary">
            <UserRoundCheck className="size-3.5" /> {lookupNote}
          </p>
        )}
      </div>

      <div className={cn("grid gap-4", compact ? "grid-cols-2" : "sm:grid-cols-2")}>
        <Field label="Ad" htmlFor="firstName">
          <input id="firstName" name="firstName" required value={vals.firstName ?? ""} onChange={(e) => set("firstName", e.target.value)} className={inputCls} />
        </Field>
        <Field label="Soyad" htmlFor="lastName">
          <input id="lastName" name="lastName" required value={vals.lastName ?? ""} onChange={(e) => set("lastName", e.target.value)} className={inputCls} />
        </Field>
        <Field label="Doğum tarihi" htmlFor="birthDate" hint={age != null ? `${age} yaşında` : undefined}>
          <input id="birthDate" name="birthDate" type="date" required value={birth} onChange={(e) => setBirth(e.target.value)} className={inputCls} />
        </Field>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">Cinsiyet</legend>
          <div className="flex gap-2">
            {[
              ["K", "Kadın"],
              ["E", "Erkek"],
            ].map(([v, l]) => (
              <label key={v} className="flex-1 cursor-pointer">
                <input type="radio" name="gender" value={v} required checked={vals.gender === v} onChange={() => set("gender", v)} className="peer sr-only" />
                <span className="flex h-9 items-center justify-center rounded-lg border text-sm peer-checked:border-primary peer-checked:bg-accent peer-checked:font-semibold peer-focus-visible:ring-3 peer-focus-visible:ring-ring/40">
                  {l}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      {minor && (
        <div className="space-y-4 rounded-xl border bg-limestone p-4">
          <p className="text-sm font-semibold">Veli bilgileri (18 yaş altı)</p>
          <div className={cn("grid gap-4", compact ? "grid-cols-2" : "sm:grid-cols-2")}>
            <Field label="Veli adı" htmlFor="guardianFirstName">
              <input id="guardianFirstName" name="guardianFirstName" required value={vals.guardianFirstName ?? ""} onChange={(e) => set("guardianFirstName", e.target.value)} className={inputCls} />
            </Field>
            <Field label="Veli soyadı" htmlFor="guardianLastName">
              <input id="guardianLastName" name="guardianLastName" required value={vals.guardianLastName ?? ""} onChange={(e) => set("guardianLastName", e.target.value)} className={inputCls} />
            </Field>
            <Field label="Yakınlığı" htmlFor="relation">
              <select id="relation" name="relation" required value={vals.relation ?? ""} onChange={(e) => set("relation", e.target.value)} className={inputCls}>
                <option value="">Seçin</option>
                {["Anne", "Baba", "Vasi", "Diğer"].map((r) => <option key={r}>{r}</option>)}
              </select>
            </Field>
            <Field label="Velinin cep telefonu" htmlFor="guardianPhone" hint="SMS'ler veliye gider.">
              <input id="guardianPhone" name="guardianPhone" type="tel" inputMode="tel" required placeholder="05XX XXX XX XX" value={vals.guardianPhone ?? ""} onChange={(e) => set("guardianPhone", e.target.value)} className={inputCls} />
            </Field>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-end gap-2">
          <Field label={minor ? "Kursiyerin telefonu (isteğe bağlı)" : "Cep telefonu"} htmlFor="phone" className="flex-1">
            <input id="phone" name="phone" type="tel" inputMode="tel" required={!minor} placeholder="05XX XXX XX XX" value={vals.phone ?? ""} onChange={(e) => set("phone", e.target.value)} className={inputCls} />
          </Field>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-9"
            disabled={busy || !contactPhone || (codeState.verified && codeState.phone === contactPhone)}
            onClick={() =>
              startBusy(async () => {
                const r = await deskSendCode(contactPhone);
                if (!r.ok) return void toast.error(r.error);
                setCodeState({ phone: contactPhone, sent: true, verified: false, devCode: r.devCode });
                toast.success("Kod gönderildi");
              })
            }
          >
            <ShieldCheck /> SMS ile doğrula
          </Button>
        </div>
        {codeState.verified && codeState.phone === contactPhone ? (
          <p className="flex items-center gap-1.5 text-xs font-medium text-status-open">
            <CheckCircle2 className="size-3.5" /> Telefon doğrulandı
          </p>
        ) : codeState.sent && codeState.phone === contactPhone ? (
          <div className="space-y-2 rounded-lg border p-3">
            {codeState.devCode && (
              <p className="rounded-md bg-sun-wash px-2.5 py-1.5 text-xs text-status-wait">
                Test modu: SMS gönderilmedi, kod <strong className="font-mono tracking-widest">{codeState.devCode}</strong>
              </p>
            )}
            <div className="flex gap-2">
              <input aria-label="SMS kodu" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} placeholder="6 haneli kod" className={cn(inputCls, "font-mono tracking-[0.3em]")} />
              <Button
                type="button"
                size="lg"
                className="h-9"
                disabled={busy || code.length !== 6}
                onClick={() =>
                  startBusy(async () => {
                    const r = await deskVerifyCode(contactPhone, code);
                    if (!r.ok) return void toast.error(r.error);
                    setCodeState((c) => ({ ...c, verified: true }));
                  })
                }
              >
                Doğrula
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            {minor ? "Kod velinin telefonuna gider. " : ""}Doğrulanmazsa kayıtta “telefon doğrulanmadı” olarak görünür.
          </p>
        )}
      </div>

      <div className={cn("grid gap-4", compact ? "grid-cols-1" : "sm:grid-cols-2")}>
        <Field label="Mahalle" htmlFor="neighborhood">
          <select id="neighborhood" name="neighborhood" value={vals.neighborhood ?? ""} onChange={(e) => set("neighborhood", e.target.value)} className={inputCls}>
            <option value="">Seçin</option>
            {neighborhoods.map((n) => <option key={n}>{n}</option>)}
          </select>
        </Field>
        <Field label="Açık adres (isteğe bağlı)" htmlFor="address">
          <input id="address" name="address" value={vals.address ?? ""} onChange={(e) => set("address", e.target.value)} className={inputCls} />
        </Field>
      </div>

      {group && !minor && group.req.contact.level !== "off" && (
        <fieldset className="space-y-4 rounded-xl border bg-limestone p-4">
          <legend className="px-1 text-sm font-semibold">
            Acil durumda aranacak kişi{group.req.contact.level === "optional" ? " (isteğe bağlı)" : ""}
          </legend>
          <div className={cn("grid gap-4", compact ? "grid-cols-2" : "sm:grid-cols-3")}>
            <Field label="Adı soyadı" htmlFor="emergencyName">
              <input id="emergencyName" name="emergencyName" required={group.req.contact.level === "required"} value={vals.emergencyName ?? ""} onChange={(e) => set("emergencyName", e.target.value)} className={inputCls} />
            </Field>
            <Field label="Yakınlığı" htmlFor="emergencyRelation">
              <select id="emergencyRelation" name="emergencyRelation" required={group.req.contact.level === "required"} value={vals.emergencyRelation ?? ""} onChange={(e) => set("emergencyRelation", e.target.value)} className={inputCls}>
                <option value="">Seçin</option>
                {["Eş", "Anne", "Baba", "Kardeş", "Çocuğu", "Akraba", "Arkadaş", "Diğer"].map((r) => <option key={r}>{r}</option>)}
              </select>
            </Field>
            <Field label="Cep telefonu" htmlFor="emergencyPhone">
              <input id="emergencyPhone" name="emergencyPhone" type="tel" inputMode="tel" required={group.req.contact.level === "required"} placeholder="05XX XXX XX XX" value={vals.emergencyPhone ?? ""} onChange={(e) => set("emergencyPhone", e.target.value)} className={inputCls} />
            </Field>
          </div>
        </fieldset>
      )}

      <div className="space-y-4 border-t pt-4">
        <label className="flex items-start gap-2.5 text-sm">
          <input type="checkbox" name="privacy" required className="mt-0.5 size-4 accent-[var(--vine)]" />
          Kişi aydınlatma metni hakkında bilgilendirildi
        </label>
        <div className={cn("grid gap-4", compact ? "grid-cols-1" : "sm:grid-cols-2")}>
          <YesNo name="photoVideo" legend="Fotoğraf ve video izni" />
          <YesNo name="smsAnnouncements" legend="Duyuru SMS'leri" />
        </div>
        {group && group.req.health.level !== "off" && (
          <div className="space-y-3 rounded-xl border p-4">
            <p className="text-sm font-semibold">Sağlık beyanı{group.req.health.level === "optional" ? " (isteğe bağlı)" : ""}</p>
            <div tabIndex={0} role="region" aria-label="Sağlık beyanı metni" className="max-h-40 overflow-y-auto whitespace-pre-line rounded-lg bg-muted/60 p-3 text-xs leading-relaxed outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
              {group.req.health.text ?? "Kursa katılmama engel bir sağlık durumum olmadığını beyan ederim."}
            </div>
            <label className="flex items-start gap-2.5 text-sm">
              <input type="checkbox" name="health" required={group.req.health.level === "required"} className="mt-0.5 size-4 accent-[var(--vine)]" />
              Kişi beyanı okudu ve onayladı
            </label>
            <Field label="Bildirdiği rahatsızlık (isteğe bağlı)" htmlFor="healthNote" hint="Ör. astım, tansiyon, diyabet, alerji. Yalnız kurs sorumluları görür.">
              <textarea id="healthNote" name="healthNote" rows={2} maxLength={500} value={vals.healthNote ?? ""} onChange={(e) => set("healthNote", e.target.value)} className={cn(inputCls, "h-auto py-2")} />
            </Field>
          </div>
        )}
        {group && group.req.documents.level !== "off" && (
          <Field
            label={`Belgeler${group.req.documents.level === "optional" ? " (isteğe bağlı)" : ""}`}
            htmlFor="documents"
            hint={[group.req.documents.text, `PDF ya da fotoğraf, en çok ${MAX_FILES} dosya, dosya başına 2 MB.`].filter(Boolean).join(" ")}
          >
            <input
              id="documents"
              name="documents"
              type="file"
              multiple
              accept={FILE_ACCEPT}
              required={group.req.documents.level === "required"}
              onChange={async (e) => {
                const input = e.currentTarget;
                const r = await acceptFiles([], [...(input.files ?? [])]);
                // Put the shrunk photos back into the input so the form posts them instead of the originals.
                const dt = new DataTransfer();
                r.files.forEach((f) => dt.items.add(f));
                input.files = dt.files;
                setFileNote(
                  r.problem
                    ? { bad_type: "Yalnız PDF, JPG, PNG ya da WebP yüklenebilir.", too_big: "Dosya başına en çok 2 MB.", too_many: `En çok ${MAX_FILES} dosya; fazlası çıkarıldı.` }[r.problem]
                    : r.files.length ? r.files.map((f) => `${f.name} (${sizeText(f.size)})`).join(", ") : null,
                );
              }}
              className={cn(inputCls, "h-auto py-1.5 file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-1 file:text-sm file:font-medium")}
            />
            {fileNote && <p aria-live="polite" className="text-xs text-muted-foreground">{fileNote}</p>}
          </Field>
        )}
        {group?.education && (
          <label className="flex items-start gap-2.5 text-sm">
            <input type="checkbox" name="education" required className="mt-0.5 size-4 accent-[var(--vine)]" />
            Öğrenim şartını sağlıyor: {group.education}
          </label>
        )}
        <label className="flex items-start gap-2.5 rounded-lg border-2 border-primary/40 bg-accent/60 p-3 text-sm font-semibold">
          <input type="checkbox" name="idSeen" required className="mt-0.5 size-4 accent-[var(--vine)]" />
          Kimliği gördüm
        </label>
      </div>
      <SubmitButton pending={submitting} className="h-11 w-full text-base">Kaydet ve SMS gönder</SubmitButton>
      <p className="text-center text-xs text-muted-foreground">Grupta yer varsa kesin kayıt hemen yapılır; yoksa kişi yedeğe yazılır.</p>
    </form>
  );
}
