"use client";
import { useActionState } from "react";
import { KeyRound, Loader2, MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cancelLogin, loginAction, type LoginState } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, { step: "password" } as LoginState);
  const onCode = state.step === "code";

  if (onCode) {
    const err = state.error;
    return (
      <form action={action} className="space-y-5">
        <input type="hidden" name="step" value="code" />
        <div className="flex items-start gap-3 rounded-xl border bg-limestone px-4 py-3 text-sm">
          <MessageSquareText className="mt-0.5 size-4 shrink-0 text-primary" />
          <p>
            Kod <strong>{state.phoneHint}</strong> numarasına gönderildi. Kod 3 dakika geçerli.
          </p>
        </div>
        {state.devCode && (
          <p className="rounded-lg bg-sun-wash px-3 py-2 text-sm text-[color:var(--status-wait)]">
            Test modu: SMS gönderilmedi, kod <strong className="font-mono tracking-widest">{state.devCode}</strong>
          </p>
        )}
        <div className="space-y-2">
          <Label htmlFor="code">SMS kodu</Label>
          <Input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            autoFocus
            className="h-12 text-center font-mono text-xl tracking-[0.5em]"
            aria-invalid={!!err}
            aria-describedby={err ? "code-err" : undefined}
          />
          {err && (
            <p id="code-err" role="alert" className="text-sm text-destructive">
              {err}
            </p>
          )}
        </div>
        <Button type="submit" size="lg" className="h-11 w-full text-base" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null} Girişi tamamla
        </Button>
        <Button type="button" variant="ghost" className="w-full" onClick={() => cancelLogin()}>
          Farklı hesapla giriş yap
        </Button>
      </form>
    );
  }

  const err = state.error;
  return (
    <form action={action} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="username">Kullanıcı adı</Label>
        <Input id="username" name="username" autoComplete="username" required autoFocus className="h-11" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Parola</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required className="h-11" />
      </div>
      {err && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-destructive">
          {err}
        </p>
      )}
      <Button type="submit" size="lg" className="h-11 w-full text-base" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <KeyRound />} Devam
      </Button>
    </form>
  );
}
