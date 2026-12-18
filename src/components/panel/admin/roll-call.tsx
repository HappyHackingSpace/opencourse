"use client";
import { useState } from "react";
import { Check, CircleSlash, Clock, HeartPulse, PhoneCall } from "lucide-react";
import { formatPhone } from "@/domain/phone";
import { ActionForm, SubmitButton } from "./action-form";
import { saveAttendance } from "@/app/(staff)/dashboard/(app)/attendance/actions";
import { cn } from "@/lib/utils";

type Status = "present" | "absent" | "excused";
type Person = {
  personId: number;
  name: string;
  absences: number;
  status: Status | null;
  healthNote?: string | null;
  emergency?: { name: string; relation: string; phone: string } | null;
};

const OPTIONS: { v: Status; label: string; icon: typeof Check; on: string }[] = [
  { v: "present", label: "Var", icon: Check, on: "bg-status-open text-white border-status-open" },
  { v: "absent", label: "Yok", icon: CircleSlash, on: "bg-destructive text-white border-destructive" },
  { v: "excused", label: "İzinli", icon: Clock, on: "bg-status-wait text-white border-status-wait" },
];

export function RollCall({
  groupId,
  date,
  people,
  absenceLimit,
}: {
  groupId: number;
  date: string;
  people: Person[];
  absenceLimit: number;
}) {
  const [marks, setMarks] = useState<Record<number, Status>>(() =>
    Object.fromEntries(people.map((p) => [p.personId, p.status ?? "present"])),
  );
  const counts = OPTIONS.map((o) => Object.values(marks).filter((m) => m === o.v).length);
  const alreadyTaken = people.some((p) => p.status);

  return (
    <ActionForm action={saveAttendance} className="pb-28">
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="date" value={date} />
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {alreadyTaken ? "Bu ders için yoklama alınmış; değiştirip yeniden kaydedebilirsiniz." : `${people.length} kursiyer`}
        </p>
        <button
          type="button"
          className="rounded-lg px-2 py-1 text-sm font-medium text-primary hover:bg-accent"
          onClick={() => setMarks(Object.fromEntries(people.map((p) => [p.personId, "present" as Status])))}
        >
          Hepsini var işaretle
        </button>
      </div>
      <ul className="divide-y rounded-2xl bg-card shadow-soft ring-1 ring-border/60">
        {people.map((p) => (
          <li key={p.personId} className="flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <input type="hidden" name={`p_${p.personId}`} value={marks[p.personId]} />
            <div className="min-w-0">
              <p className="truncate text-base font-medium">{p.name}</p>
              {p.absences > 0 && (
                <p className={cn("text-xs", p.absences >= absenceLimit - 1 ? "font-semibold text-destructive" : "text-muted-foreground")}>
                  {p.absences} devamsızlık · sınır {absenceLimit}
                </p>
              )}
              {p.healthNote && (
                <p className="mt-1 flex gap-1.5 text-xs text-status-wait">
                  <HeartPulse className="mt-px size-3.5 shrink-0" aria-hidden />
                  <span><span className="font-semibold">Sağlık:</span> {p.healthNote}</span>
                </p>
              )}
              {p.emergency && (
                <p className="mt-1 flex gap-1.5 text-xs text-muted-foreground">
                  <PhoneCall className="mt-px size-3.5 shrink-0" aria-hidden />
                  <span>
                    Acil: {p.emergency.name} ({p.emergency.relation}),{" "}
                    <a href={`tel:${p.emergency.phone}`} className="font-medium tabular-nums text-primary hover:underline">{formatPhone(p.emergency.phone)}</a>
                  </span>
                </p>
              )}
            </div>
            <div role="radiogroup" aria-label={`${p.name} yoklama`} className="grid grid-cols-3 gap-1.5 sm:w-72">
              {OPTIONS.map((o) => {
                const active = marks[p.personId] === o.v;
                const Icon = o.icon;
                return (
                  <button
                    key={o.v}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setMarks((m) => ({ ...m, [p.personId]: o.v }))}
                    className={cn(
                      "flex h-11 items-center justify-center gap-1.5 rounded-lg border text-sm font-semibold transition-colors",
                      active ? o.on : "bg-background text-muted-foreground hover:bg-muted",
                    )}
                  >
                    <Icon className="size-4" aria-hidden />
                    {o.label}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 px-4 py-3 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <p className="text-sm">
            <span className="font-semibold text-status-open">{counts[0]} var</span>
            <span className="mx-2 text-muted-foreground">/</span>
            <span className="font-semibold text-destructive">{counts[1]} yok</span>
            <span className="mx-2 text-muted-foreground">/</span>
            <span className="font-semibold text-status-wait">{counts[2]} izinli</span>
          </p>
          <SubmitButton size="lg" className="h-11 px-6 text-base">
            Yoklamayı kaydet
          </SubmitButton>
        </div>
      </div>
    </ActionForm>
  );
}
