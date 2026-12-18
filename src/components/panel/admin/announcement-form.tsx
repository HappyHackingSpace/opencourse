"use client";
import { ActionForm, SubmitButton } from "./action-form";
import { Field, checkCls, inputCls, selectCls } from "./field";
import { LangFields } from "./lang-tabs";
import { deleteAnnouncement, saveAnnouncement } from "@/app/(staff)/dashboard/(app)/announcements/actions";

type A = {
  id?: number;
  kind: "announcement" | "event";
  titleTr?: string | null;
  titleKmr?: string | null;
  titleZza?: string | null;
  bodyTr?: string | null;
  bodyKmr?: string | null;
  bodyZza?: string | null;
  date: string;
  location?: string | null;
  published: boolean;
  directorateId?: number | null;
};

export function AnnouncementForm({ a, directorates }: { a: A; directorates: { id: number; name: string }[] | null }) {
  return (
    <div className="max-w-3xl space-y-4">
      <ActionForm action={saveAnnouncement} className="space-y-5 rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-5">
        {a.id && <input type="hidden" name="id" value={a.id} />}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Tür" htmlFor="kind">
            <select id="kind" name="kind" defaultValue={a.kind} className={selectCls}>
              <option value="announcement">Duyuru</option>
              <option value="event">Etkinlik</option>
            </select>
          </Field>
          <Field label="Tarih" htmlFor="date">
            <input id="date" type="date" name="date" required defaultValue={a.date} className={inputCls} />
          </Field>
          {directorates ? (
            <Field label="Müdürlük" htmlFor="directorateId">
              <select id="directorateId" name="directorateId" defaultValue={a.directorateId ?? ""} className={selectCls}>
                <option value="">Belediye geneli</option>
                {directorates.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </Field>
          ) : (
            <Field label="Yer" htmlFor="location">
              <input id="location" name="location" defaultValue={a.location ?? ""} className={inputCls} placeholder="ör. Papatya Kadın Merkezi" />
            </Field>
          )}
        </div>
        {directorates && (
          <Field label="Yer" htmlFor="location" hint="Etkinlikler için">
            <input id="location" name="location" defaultValue={a.location ?? ""} className={inputCls} />
          </Field>
        )}
        <LangFields base="title" label="Başlık" values={{ Tr: a.titleTr, Kmr: a.titleKmr, Zza: a.titleZza }} />
        <LangFields base="body" label="Metin" multiline rows={6} values={{ Tr: a.bodyTr, Kmr: a.bodyKmr, Zza: a.bodyZza }} />
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="published" defaultChecked={a.published} className={checkCls} />
            Sitede yayınla
          </label>
          <SubmitButton size="lg">{a.id ? "Değişiklikleri kaydet" : "Duyuruyu oluştur"}</SubmitButton>
        </div>
      </ActionForm>
      {a.id && (
        <ActionForm action={deleteAnnouncement} confirm="Duyuru silinsin mi?">
          <input type="hidden" name="id" value={a.id} />
          <SubmitButton variant="destructive" size="sm">Duyuruyu sil</SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}
