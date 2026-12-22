"use client";
import { useActionState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Check, Field, FormSection, SubmitButton, inputCls, textareaCls, useResultToast, keepValuesOnSubmit } from "@/components/panel/ops/form";
import { deleteGroup, saveGroup, type FormState } from "../actions";
import type { schema } from "@/db";

type Group = typeof schema.groups.$inferSelect;
const DAYS = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];

export function GroupForm({
  group,
  courseId,
  termId,
  instructorIds,
  centers,
  instructors,
  terms,
  locked,
}: {
  group?: Group;
  courseId: number;
  termId: number;
  instructorIds: number[];
  centers: { id: number; name: string; own: boolean }[];
  instructors: { id: number; name: string; branches: string | null }[];
  terms: { id: number; name: string }[];
  locked: boolean;
}) {
  const [state, action, pending] = useActionState(saveGroup, {} as FormState);
  useResultToast(state);
  const router = useRouter();
  const [deleting, startDelete] = useTransition();
  const g = group;

  return (
    <form method="post" onSubmit={keepValuesOnSubmit(action)} className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60 px-5">
      {g && <input type="hidden" name="id" value={g.id} />}
      <input type="hidden" name="courseId" value={courseId} />
      <FormSection title="Yer ve dönem" description="Merkez, gün-saat ve kontenjan girilmeden grup sitede “Yakında” görünür ve başvuru almaz.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Dönem" htmlFor="termId">
            <select id="termId" name="termId" defaultValue={g?.termId ?? termId} className={inputCls}>
              {terms.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
          <Field label="Merkez" htmlFor="centerId">
            <select id="centerId" name="centerId" defaultValue={g?.centerId ?? ""} className={inputCls}>
              <option value="">Belirsiz</option>
              <optgroup label="Müdürlüğünüzün merkezleri">
                {centers.filter((c) => c.own).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </optgroup>
              <optgroup label="Diğer merkezler">
                {centers.filter((c) => !c.own).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </optgroup>
            </select>
          </Field>
          <Field label="Grup adı" htmlFor="label" hint="ör. Sabah, Öğle, Kadın grubu">
            <input id="label" name="label" defaultValue={g?.label ?? ""} className={inputCls} />
          </Field>
        </div>
      </FormSection>

      <FormSection title="Gün ve saat">
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Günler</legend>
          <div className="flex flex-wrap gap-1.5">
            {DAYS.map((d, i) => (
              <label key={d} className="cursor-pointer">
                <input type="checkbox" name="days" value={i + 1} defaultChecked={g?.days.includes(i + 1)} className="peer sr-only" />
                <span className="inline-flex h-9 items-center rounded-lg border px-3 text-sm transition-colors peer-checked:border-primary peer-checked:bg-accent peer-checked:font-semibold peer-checked:text-accent-foreground peer-focus-visible:ring-3 peer-focus-visible:ring-ring/40">
                  {d}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Başlangıç" htmlFor="startTime">
            <input id="startTime" name="startTime" type="time" defaultValue={g?.startTime ?? ""} className={inputCls} />
          </Field>
          <Field label="Bitiş" htmlFor="endTime">
            <input id="endTime" name="endTime" type="time" defaultValue={g?.endTime ?? ""} className={inputCls} />
          </Field>
          <Field label="Gün notu" htmlFor="daysNote" hint="Günler belli değilse sitede görünür">
            <input id="daysNote" name="daysNote" defaultValue={g?.daysNote ?? ""} placeholder="ör. Haftada 4 gün" className={inputCls} />
          </Field>
        </div>
      </FormSection>

      <FormSection title="Kontenjan ve yerleştirme" description="Sıra: kontenjan dolana kadar başvuranlar asil olur. Kura: başvuru süresi bitince bir kez çekilir.">
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="Kontenjan" htmlFor="capacity">
            <input id="capacity" name="capacity" type="number" min={1} defaultValue={g?.capacity ?? ""} className={inputCls} />
          </Field>
          <Field label="Yedek sınırı" htmlFor="waitlistLimit">
            <input id="waitlistLimit" name="waitlistLimit" type="number" min={0} defaultValue={g?.waitlistLimit ?? 10} className={inputCls} />
          </Field>
          <Field label="Yerleştirme" htmlFor="placementMethod">
            <select id="placementMethod" name="placementMethod" defaultValue={g?.placementMethod ?? "queue"} disabled={locked} className={inputCls}>
              <option value="queue">Başvuru sırası</option>
              <option value="lottery">Kura</option>
            </select>
            {locked && <input type="hidden" name="placementMethod" value={g?.placementMethod} />}
          </Field>
          <Field label="Kesin kayıt süresi (saat)" htmlFor="confirmHours">
            <input id="confirmHours" name="confirmHours" type="number" min={1} max={720} defaultValue={g?.confirmHours ?? 48} className={inputCls} />
          </Field>
        </div>
      </FormSection>

      <FormSection title="Uygunluk" description="Boş bırakılan alanlarda kursun ayarı geçerlidir.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="En küçük yaş" htmlFor="ageMin">
            <input id="ageMin" name="ageMin" type="number" min={0} defaultValue={g?.ageMin ?? ""} className={inputCls} />
          </Field>
          <Field label="En büyük yaş" htmlFor="ageMax">
            <input id="ageMax" name="ageMax" type="number" min={0} defaultValue={g?.ageMax ?? ""} className={inputCls} />
          </Field>
          <Field label="Cinsiyet" htmlFor="gender">
            <select id="gender" name="gender" defaultValue={g?.gender ?? ""} className={inputCls}>
              <option value="">Kursun ayarı</option>
              <option value="mixed">Karma</option>
              <option value="K">Yalnız kadın</option>
              <option value="E">Yalnız erkek</option>
            </select>
          </Field>
        </div>
      </FormSection>

      <FormSection title="Eğitmenler" description="Eğitmen adları, sitede görünsün işaretliyse kurs sayfasında yer alır.">
        {instructors.length === 0 ? (
          <p className="text-sm text-muted-foreground">Müdürlüğünüzde tanımlı eğitmen yok.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {instructors.map((i) => (
              <label key={i.id} className="flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm has-checked:border-primary has-checked:bg-accent">
                <input type="checkbox" name="instructors" value={i.id} defaultChecked={instructorIds.includes(i.id)} className="size-4 accent-[var(--vine)]" />
                <span>
                  {i.name}
                  {i.branches && <span className="block text-xs text-muted-foreground">{i.branches}</span>}
                </span>
              </label>
            ))}
          </div>
        )}
      </FormSection>

      <FormSection title="Yayın">
        <Field label="İç not" htmlFor="note">
          <textarea id="note" name="note" defaultValue={g?.note ?? ""} className={textareaCls} rows={2} />
        </Field>
        <Check name="published" defaultChecked={g ? g.published : true} label="Sitede yayında" />
      </FormSection>

      <div className="flex items-center justify-between gap-3 border-t py-4">
        {g ? (
          <Button
            type="button"
            variant="destructive"
            disabled={deleting}
            onClick={() => {
              if (!confirm("Grup silinsin mi? Başvurusu olan grup silinemez.")) return;
              startDelete(async () => {
                const r = await deleteGroup(g.id);
                if (r.error) toast.error(r.error);
                else {
                  toast.success(r.ok);
                  router.push(`/dashboard/courses/${courseId}`);
                }
              });
            }}
          >
            <Trash2 /> Grubu sil
          </Button>
        ) : (
          <span />
        )}
        <SubmitButton pending={pending}>{g ? "Grubu kaydet" : "Grubu oluştur"}</SubmitButton>
      </div>
    </form>
  );
}
