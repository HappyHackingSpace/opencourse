"use client";
import { useActionState } from "react";
import { Check, Field, SubmitButton, inputCls, useResultToast, keepValuesOnSubmit } from "@/components/panel/ops/form";
import { copyTerm, saveTerm, type FormState } from "../actions";

type Term = {
  id: number;
  name: string;
  opens: string;
  closes: string;
  classesStart: string;
  classesEnd: string;
  maxCoursesPerPerson: number;
  active: boolean;
};

export function TermForm({ term }: { term?: Term }) {
  const [state, action, pending] = useActionState(saveTerm, {} as FormState);
  useResultToast(state);
  return (
    <form method="post" onSubmit={keepValuesOnSubmit(action)} className="grid gap-4">
      {term && <input type="hidden" name="id" value={term.id} />}
      <Field label="Dönem adı" htmlFor="name">
        <input id="name" name="name" required defaultValue={term?.name} placeholder="ör. 2027 Bahar Dönemi" className={inputCls} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Başvuru açılışı" htmlFor="applyOpensAt">
          <input id="applyOpensAt" name="applyOpensAt" type="datetime-local" required defaultValue={term?.opens} className={inputCls} />
        </Field>
        <Field label="Başvuru kapanışı" htmlFor="applyClosesAt">
          <input id="applyClosesAt" name="applyClosesAt" type="datetime-local" required defaultValue={term?.closes} className={inputCls} />
        </Field>
        <Field label="Ders başlangıcı" htmlFor="classesStart" hint="Yaş bu tarihe göre hesaplanır.">
          <input id="classesStart" name="classesStart" type="date" required defaultValue={term?.classesStart} className={inputCls} />
        </Field>
        <Field label="Ders bitişi" htmlFor="classesEnd">
          <input id="classesEnd" name="classesEnd" type="date" required defaultValue={term?.classesEnd} className={inputCls} />
        </Field>
      </div>
      <Field label="Kişi başına kurs sınırı" htmlFor="maxCoursesPerPerson">
        <input id="maxCoursesPerPerson" name="maxCoursesPerPerson" type="number" min={1} max={10} defaultValue={term?.maxCoursesPerPerson ?? 2} className={`${inputCls} max-w-32`} />
      </Field>
      <Check name="active" defaultChecked={term ? term.active : true} label="Sitede görünür" />
      <div>
        <SubmitButton pending={pending}>{term ? "Dönemi kaydet" : "Dönemi oluştur"}</SubmitButton>
      </div>
    </form>
  );
}

export function CopyTermForm({ terms }: { terms: { id: number; name: string }[] }) {
  const [state, action, pending] = useActionState(copyTerm, {} as FormState);
  useResultToast(state);
  return (
    <form method="post" onSubmit={keepValuesOnSubmit(action)} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Kaynak dönem" htmlFor="from">
          <select id="from" name="from" className={inputCls} defaultValue={terms[1]?.id}>
            {terms.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </Field>
        <Field label="Hedef dönem" htmlFor="to">
          <select id="to" name="to" className={inputCls} defaultValue={terms[0]?.id}>
            {terms.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </Field>
      </div>
      <p className="text-xs text-muted-foreground">
        Gruplar merkez, gün-saat, kontenjan ve eğitmenleriyle kopyalanır; başvurular kopyalanmaz. Kopyalanan gruplar yayında olmaz.
      </p>
      <div>
        <SubmitButton pending={pending} variant="outline">Grupları kopyala</SubmitButton>
      </div>
    </form>
  );
}
