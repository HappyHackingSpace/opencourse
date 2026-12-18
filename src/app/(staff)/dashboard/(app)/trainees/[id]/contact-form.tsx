"use client";
import { useActionState } from "react";
import { Field, SubmitButton, inputCls, useResultToast, keepValuesOnSubmit } from "@/components/panel/ops/form";
import { updateContact, type ContactState } from "../actions";

export function ContactForm({
  person,
  neighborhoods,
}: {
  person: { id: number; phone: string | null; email: string | null; neighborhood: string | null; address: string | null };
  neighborhoods: string[];
}) {
  const [state, action, pending] = useActionState(updateContact, {} as ContactState);
  useResultToast(state);
  return (
    <form method="post" onSubmit={keepValuesOnSubmit(action)} className="grid gap-3">
      <input type="hidden" name="id" value={person.id} />
      <Field label="Cep telefonu" htmlFor="phone">
        <input id="phone" name="phone" type="tel" defaultValue={person.phone ?? ""} className={inputCls} />
      </Field>
      <Field label="E-posta" htmlFor="email">
        <input id="email" name="email" type="email" defaultValue={person.email ?? ""} className={inputCls} />
      </Field>
      <Field label="Mahalle" htmlFor="neighborhood">
        <select id="neighborhood" name="neighborhood" defaultValue={person.neighborhood ?? ""} className={inputCls}>
          <option value="">Seçin</option>
          {[...new Set([...(person.neighborhood ? [person.neighborhood] : []), ...neighborhoods])].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </Field>
      <Field label="Açık adres" htmlFor="address">
        <input id="address" name="address" defaultValue={person.address ?? ""} className={inputCls} />
      </Field>
      <div>
        <SubmitButton pending={pending} variant="outline">Kaydet</SubmitButton>
      </div>
    </form>
  );
}
