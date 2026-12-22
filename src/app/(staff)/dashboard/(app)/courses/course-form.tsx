"use client";
import { useActionState } from "react";
import Link from "next/link";
import { Check, Field, FormSection, SubmitButton, inputCls, textareaCls, useResultToast, keepValuesOnSubmit } from "@/components/panel/ops/form";
import { saveCourse, type FormState } from "./actions";
import type { schema } from "@/db";

type Course = typeof schema.courses.$inferSelect;
type Opt = { id: number; name: string };

const LANGS = [
  { k: "Tr", label: "Türkçe" },
  { k: "Kmr", label: "Kurmancî" },
  { k: "Zza", label: "Zazakî" },
] as const;

export function CourseForm({
  course,
  categories,
  directorates,
  fixedDirectorate,
}: {
  course?: Course;
  categories: Opt[];
  directorates: Opt[];
  fixedDirectorate: boolean;
}) {
  const [state, action, pending] = useActionState(saveCourse, {} as FormState);
  useResultToast(state);
  const c = course;
  return (
    <form method="post" onSubmit={keepValuesOnSubmit(action)} className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60 px-5">
      {c && <input type="hidden" name="id" value={c.id} />}
      <FormSection title="Temel bilgiler" description="Kurs adı ve açıklaması sitede görünür. Kürtçe alanlar boşsa Türkçesi gösterilir.">
        <div className="grid gap-4 sm:grid-cols-3">
          {LANGS.map((l) => (
            <Field key={l.k} label={`Kurs adı (${l.label})`} htmlFor={`name${l.k}`}>
              <input id={`name${l.k}`} name={`name${l.k}`} defaultValue={c?.[`name${l.k}`] ?? ""} required={l.k === "Tr"} className={inputCls} />
            </Field>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kategori" htmlFor="categoryId">
            <select id="categoryId" name="categoryId" defaultValue={c?.categoryId ?? ""} required className={inputCls}>
              <option value="">Seçin</option>
              {categories.map((x) => (
                <option key={x.id} value={x.id}>{x.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Müdürlük" htmlFor="directorateId">
            <select id="directorateId" name="directorateId" defaultValue={c?.directorateId ?? directorates[0]?.id} disabled={fixedDirectorate} className={inputCls}>
              {directorates.map((x) => (
                <option key={x.id} value={x.id}>{x.name}</option>
              ))}
            </select>
          </Field>
        </div>
        {LANGS.map((l) => (
          <Field key={l.k} label={`Açıklama (${l.label})`} htmlFor={`desc${l.k}`}>
            <textarea id={`desc${l.k}`} name={`desc${l.k}`} defaultValue={c?.[`desc${l.k}`] ?? ""} className={textareaCls} rows={l.k === "Tr" ? 3 : 2} />
          </Field>
        ))}
      </FormSection>

      <FormSection title="Kimler katılabilir" description="Gruplar bu değerleri kendi ayarlarıyla daraltabilir. Yaş, dönemin ders başlangıç tarihine göre hesaplanır.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="En küçük yaş" htmlFor="ageMin">
            <input id="ageMin" name="ageMin" type="number" min={0} max={99} defaultValue={c?.ageMin ?? ""} className={inputCls} />
          </Field>
          <Field label="En büyük yaş" htmlFor="ageMax" hint="Boş bırakılırsa üst sınır yok">
            <input id="ageMax" name="ageMax" type="number" min={0} max={120} defaultValue={c?.ageMax ?? ""} className={inputCls} />
          </Field>
          <Field label="Cinsiyet" htmlFor="gender">
            <select id="gender" name="gender" defaultValue={c?.gender ?? "mixed"} className={inputCls}>
              <option value="mixed">Karma</option>
              <option value="K">Yalnız kadın</option>
              <option value="E">Yalnız erkek</option>
            </select>
          </Field>
        </div>
        <Field label="Öğrenim şartı" htmlFor="educationReq" hint="Doluysa başvuran bu şartı sağladığını onaylar.">
          <input id="educationReq" name="educationReq" defaultValue={c?.educationReq ?? ""} placeholder="ör. 12. sınıf öğrencisi ya da mezun" className={inputCls} />
        </Field>
        <p className="rounded-lg bg-muted px-3.5 py-2.5 text-sm text-muted-foreground">
          Sağlık beyanı, acil durum kişisi ve belge istekleri{" "}
          <Link href="/dashboard/settings?tab=requirements" className="font-medium text-foreground underline underline-offset-4">
            Ayarlar &gt; Kayıt koşulları
          </Link>{" "}
          bölümünden müdürlük, branş, merkez ya da kurs bazında yönetilir.
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          {LANGS.map((l) => (
            <Field key={l.k} label={`Şartlar (${l.label})`} htmlFor={`requirements${l.k}`}>
              <textarea id={`requirements${l.k}`} name={`requirements${l.k}`} defaultValue={c?.[`requirements${l.k}`] ?? ""} className={textareaCls} rows={2} />
            </Field>
          ))}
        </div>
      </FormSection>

      <FormSection title="Devam ve belge">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Devamsızlık sınırı (ders)" htmlFor="absenceLimit" hint="Sınıra yaklaşınca kursiyere ya da veliye SMS gider.">
            <input id="absenceLimit" name="absenceLimit" type="number" min={0} max={60} defaultValue={c?.absenceLimit ?? 4} className={inputCls} />
          </Field>
          <Field label="Verilecek belge" htmlFor="certificateType">
            <input id="certificateType" name="certificateType" defaultValue={c?.certificateType ?? "Katılım belgesi"} className={inputCls} />
          </Field>
        </div>
        <Field label="İç not" htmlFor="note" hint="Yalnız panelde görünür.">
          <textarea id="note" name="note" defaultValue={c?.note ?? ""} className={textareaCls} rows={2} />
        </Field>
        <Check name="published" defaultChecked={c ? c.published : true} label="Sitede yayında" />
      </FormSection>
      <div className="flex justify-end border-t py-4">
        <SubmitButton pending={pending}>{c ? "Kursu kaydet" : "Kursu oluştur"}</SubmitButton>
      </div>
    </form>
  );
}
