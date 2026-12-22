"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AlertCircle, FlaskConical, Loader2 } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { fmt } from "@/i18n/fmt";
import { isValidTckn } from "@/domain/tckn";
import { cancelMyApplication, citizenSignOut, requestLookup, verifyLookup } from "@/app/[locale]/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

const field =
  "h-12 w-full rounded-xl border border-input bg-card px-3.5 text-base outline-none focus:border-ring focus:ring-3 focus:ring-ring/30 aria-invalid:border-destructive";

export function LookupForm() {
  const { t } = useI18n();
  const router = useRouter();
  const [tckn, setTckn] = useState("");
  const [sent, setSent] = useState<{ devCode?: string } | null>(null);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="space-y-5">
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!isValidTckn(tckn)) return setMsg(t.apply.invalidTckn);
          setMsg(null);
          start(async () => {
            const r = await requestLookup(tckn);
            if (!r.ok) return setMsg(r.error === "rate_limited" ? t.apply.rateLimited : t.apply.invalidTckn);
            setSent({ devCode: r.devCode });
            setMsg(t.my.codeSentGeneric);
          });
        }}
      >
        <div className="space-y-1.5">
          <label htmlFor="lookup-tckn" className="block font-medium">{t.my.tckn}</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="lookup-tckn"
              inputMode="numeric"
              maxLength={11}
              value={tckn}
              onChange={(e) => {
                setTckn(e.target.value.replace(/\D/g, ""));
                setSent(null);
              }}
              className={`${field} tracking-wider tabular-nums sm:flex-1`}
            />
            <Button type="submit" size="lg" variant={sent ? "outline" : "default"} className="rounded-full h-12 px-6 text-base" disabled={pending}>
              {pending && !sent && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {t.my.sendCode}
            </Button>
          </div>
        </div>
      </form>

      <p aria-live="polite" className="text-[0.95rem]">{msg}</p>

      {sent?.devCode && (
        <p className="flex items-center gap-2 rounded-xl border border-dashed border-sun/60 bg-sun-wash px-4 py-3 text-sm text-[#6b4710]" role="note">
          <FlaskConical className="size-4 shrink-0" aria-hidden />
          {fmt(t.apply.devCode, { code: sent.devCode })}
        </p>
      )}

      {sent && (
        <form
          noValidate
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await verifyLookup(tckn, code);
              if (r.ok) router.refresh();
              else setMsg(r.error === "expired" ? t.apply.codeExpired : r.error === "too_many" ? t.apply.codeTooMany : t.apply.codeInvalid);
            });
          }}
        >
          <label htmlFor="lookup-code" className="block font-medium">{t.my.code}</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="lookup-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              className={`${field} text-center font-heading text-2xl tracking-[0.5em] tabular-nums sm:w-56`}
            />
            <Button type="submit" size="lg" className="rounded-full h-12 px-6 text-base" disabled={pending || code.length !== 6}>
              {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {t.my.login}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

export function CancelButton({ id, label }: { id: number; label: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <>
      <Button variant="outline" size="lg" className="rounded-full h-11 text-destructive" onClick={() => setOpen(true)}>
        {t.my.cancel}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg">{label}</DialogTitle>
            <DialogDescription className="flex gap-2 text-[0.95rem]">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> {t.my.cancelConfirm}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="ghost" size="lg" className="rounded-full h-11" onClick={() => setOpen(false)}>
              {t.my.cancelNo}
            </Button>
            <Button
              size="lg"
              className="rounded-full h-11 bg-destructive text-white hover:bg-destructive/90"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await cancelMyApplication(id);
                  setOpen(false);
                  if (r.ok) toast.success(t.my.cancelled);
                  else toast.error(t.common.error);
                  router.refresh();
                })
              }
            >
              {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {t.my.cancelYes}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function SignOutButton() {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="ghost"
      size="lg"
      className="rounded-full h-11"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await citizenSignOut();
          router.refresh();
        })
      }
    >
      {t.my.logout}
    </Button>
  );
}
