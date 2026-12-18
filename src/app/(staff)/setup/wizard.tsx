"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { Check, ImageUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, checkCls, inputCls } from "@/components/panel/admin/field";
import { MIN_PASSWORD_LENGTH } from "@/domain/password-rules";
import { cn } from "@/lib/utils";
import { finishSetup, sendTestSms, verifyCode, type SetupResult } from "./actions";

const STEPS = [
  { title: "Kurulum kodu", lead: "Bu kurulumu sunucuya erişimi olan kişinin yaptığını doğrulayalım." },
  { title: "Kurum", lead: "Sitede ve belgelerde görünecek ad ve iletişim bilgileri." },
  { title: "Logo ve diller", lead: "Logo sitenin başında, panelde ve belgelerde görünür." },
  { title: "İlk yönetici", lead: "Bu hesap her şeyi yönetir: müdürlükler, kullanıcılar, ayarlar." },
  { title: "SMS ve bitiş", lead: "Girişler ve başvurular SMS koduyla doğrulanır." },
] as const;

export function SetupWizard({ smsMode }: { smsMode: "mock" | "live" }) {
  const form = useRef<HTMLFormElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState(0);
  const [result, setResult] = useState<SetupResult | null>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<"main" | "sms" | null>(null);

  useEffect(() => heading.current?.focus(), [step]);
  useEffect(() => () => void (logo && URL.revokeObjectURL(logo)), [logo]);

  const fd = () => new FormData(form.current!);
  const stepValid = () => {
    const fs = form.current?.querySelector<HTMLFieldSetElement>(`fieldset[data-step="${step}"]`);
    return fs ? [...fs.querySelectorAll<HTMLInputElement>("input")].every((i) => i.reportValidity()) : true;
  };
  const next = () => {
    setResult(null);
    if (!stepValid()) return;
    if (step === 0)
      return start(async () => {
        setBusy("main");
        const r = await verifyCode(fd());
        if (r.ok) setStep(1);
        else setResult(r);
      });
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };
  const testSms = () =>
    start(async () => {
      setResult(null);
      setBusy("sms");
      setResult(await sendTestSms(fd()));
    });
  const finish = () => {
    setResult(null);
    if (!stepValid()) return;
    start(async () => {
      setBusy("main");
      // On success the action redirects to the login page; only failures come back.
      const r = await finishSetup(fd());
      if (r) setResult(r);
    });
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_0.8fr]">
      <section className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-lg">
          <p className="text-sm font-medium text-muted-foreground">
            Adım {step + 1} / {STEPS.length}
          </p>
          <h1 ref={heading} tabIndex={-1} className="mt-1 font-heading text-3xl font-bold tracking-tight outline-none">
            {STEPS[step].title}
          </h1>
          <p className="mt-2 mb-8 text-muted-foreground">{STEPS[step].lead}</p>

          <form ref={form} onSubmit={(e) => { e.preventDefault(); if (step < STEPS.length - 1) next(); else finish(); }} noValidate>
            <fieldset data-step="0" hidden={step !== 0} className="space-y-4">
              <legend className="sr-only">Kurulum kodu</legend>
              <Field label="Kurulum kodu" htmlFor="code" hint="Sunucu günlüğünde “Setup code” satırında yazar, ör. ABCD-2345. Docker'da: docker compose logs app">
                <input id="code" name="code" required autoComplete="off" spellCheck={false} placeholder="XXXX-XXXX" className={cn(inputCls, "h-11 font-mono text-lg tracking-widest uppercase")} />
              </Field>
            </fieldset>

            <fieldset data-step="1" hidden={step !== 1} className="space-y-4">
              <legend className="sr-only">Kurum</legend>
              <Field label="Kurumun adı (Türkçe)" htmlFor="orgName_tr" hint="Ör. Örnek Belediyesi">
                <input id="orgName_tr" name="orgName_tr" required className={inputCls} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Kurmancî adı" htmlFor="orgName_kmr" hint="İsteğe bağlı">
                  <input id="orgName_kmr" name="orgName_kmr" lang="kmr" className={inputCls} />
                </Field>
                <Field label="Zazakî adı" htmlFor="orgName_zza" hint="İsteğe bağlı">
                  <input id="orgName_zza" name="orgName_zza" lang="zza" className={inputCls} />
                </Field>
              </div>
              <Field label="Kısa ad" htmlFor="orgShortName" hint="Panelde ve raporlarda, ör. ilçe ya da il adı.">
                <input id="orgShortName" name="orgShortName" required className={inputCls} />
              </Field>
              <Field label="Ana site adresi" htmlFor="mainSiteUrl" hint="İsteğe bağlı; sitenin başında “Ana siteye dön” bağlantısı olur.">
                <input id="mainSiteUrl" name="mainSiteUrl" type="url" placeholder="https://www.ornek.bel.tr" className={inputCls} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="İletişim telefonu" htmlFor="contactPhone">
                  <input id="contactPhone" name="contactPhone" type="tel" className={inputCls} />
                </Field>
                <Field label="İletişim e-postası" htmlFor="contactEmail">
                  <input id="contactEmail" name="contactEmail" type="email" className={inputCls} />
                </Field>
              </div>
            </fieldset>

            <fieldset data-step="2" hidden={step !== 2} className="space-y-6">
              <legend className="sr-only">Logo ve diller</legend>
              <div className="flex items-center gap-4">
                <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-muted ring-1 ring-border/60">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the chosen file */}
                  {logo ? <img src={logo} alt="Seçilen logo" className="size-full object-contain p-1" /> : <ImageUp className="size-7 text-muted-foreground" aria-hidden />}
                </div>
                <div className="min-w-0 flex-1">
                  <label htmlFor="logo" className="text-sm font-medium">Logo (isteğe bağlı)</label>
                  <input
                    id="logo"
                    name="logo"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      setLogo(f ? URL.createObjectURL(f) : null);
                    }}
                    className="mt-1.5 block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-medium"
                  />
                  <p className="mt-1 text-xs text-muted-foreground">PNG, JPEG ya da WebP, en fazla 500 KB. Sonra Ayarlar&apos;dan değiştirebilirsiniz.</p>
                </div>
              </div>
              <div>
                <p className="mb-2 text-sm font-medium">Sitenin dilleri</p>
                <div className="grid gap-2">
                  <label className="flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm text-muted-foreground">
                    <input type="checkbox" checked disabled className={checkCls} /> Türkçe (her zaman açık)
                  </label>
                  {[
                    ["kmr", "Kurmancî"],
                    ["zza", "Zazakî"],
                  ].map(([k, label]) => (
                    <label key={k} className="flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm has-checked:border-primary has-checked:bg-accent">
                      <input type="checkbox" name={`locale_${k}`} defaultChecked className={checkCls} /> {label}
                    </label>
                  ))}
                </div>
              </div>
            </fieldset>

            <fieldset data-step="3" hidden={step !== 3} className="space-y-4">
              <legend className="sr-only">İlk yönetici</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Ad soyad" htmlFor="fullName">
                  <input id="fullName" name="fullName" required autoComplete="name" className={inputCls} />
                </Field>
                <Field label="Kullanıcı adı" htmlFor="username" hint="Harf, rakam, nokta, tire.">
                  <input id="username" name="username" required minLength={3} maxLength={40} pattern="[a-zA-Z0-9._\-]+" autoComplete="username" className={inputCls} />
                </Field>
              </div>
              <Field label="Cep telefonu" htmlFor="phone" hint="Giriş kodları bu numaraya gider.">
                <input id="phone" name="phone" required type="tel" inputMode="tel" autoComplete="tel" placeholder="05XX XXX XX XX" className={inputCls} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Parola" htmlFor="password" hint={`En az ${MIN_PASSWORD_LENGTH} karakter.`}>
                  <input id="password" name="password" type="password" required minLength={MIN_PASSWORD_LENGTH} maxLength={128} autoComplete="new-password" className={inputCls} />
                </Field>
                <Field label="Parola (tekrar)" htmlFor="password2">
                  <input id="password2" name="password2" type="password" required minLength={MIN_PASSWORD_LENGTH} maxLength={128} autoComplete="new-password" className={inputCls} />
                </Field>
              </div>
            </fieldset>

            <fieldset data-step="4" hidden={step !== 4} className="space-y-4">
              <legend className="sr-only">SMS ve bitiş</legend>
              {smsMode === "mock" ? (
                <div className="rounded-xl border border-status-wait/30 bg-status-wait-wash p-4 text-sm">
                  <p className="font-semibold">SMS şu an deneme modunda</p>
                  <p className="mt-1 text-muted-foreground">
                    Mesajlar gönderilmez, yalnız kaydedilir. Gerçek kullanımdan önce sunucunun <code>.env</code> dosyasında SMS sağlayıcısını
                    ayarlayın (SMS_PROVIDER ve sağlayıcı bilgileri); yoksa kimse giriş kodu alamaz.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl bg-muted/60 p-4 text-sm">
                  <p className="font-semibold">SMS sağlayıcısı ayarlı</p>
                  <p className="mt-1 text-muted-foreground">Yöneticinin telefonuna bir deneme mesajı göndererek çalıştığını doğrulayın.</p>
                </div>
              )}
              <Button type="button" variant="outline" disabled={pending} onClick={testSms}>
                {pending && busy === "sms" && <Loader2 className="animate-spin" />}
                Yöneticinin telefonuna test SMS&apos;i gönder
              </Button>
              <p className="text-sm text-muted-foreground">
                Müdürlükleri, merkezleri ve kursları kurulumdan sonra Ayarlar ve Kurslar sayfalarından eklersiniz.
              </p>
            </fieldset>

            {result && (
              <p role={result.ok ? "status" : "alert"} className={cn("mt-6 rounded-lg px-3 py-2.5 text-sm", result.ok ? "bg-accent text-foreground" : "bg-destructive/10 text-destructive")}>
                {result.message}
              </p>
            )}

            <div className="mt-8 flex items-center justify-between gap-3 border-t pt-6">
              <Button type="button" variant="ghost" disabled={step === 0 || pending} onClick={() => { setResult(null); setStep((s) => s - 1); }}>
                Geri
              </Button>
              <Button type="submit" size="lg" disabled={pending}>
                {pending && busy === "main" && <Loader2 className="animate-spin" />}
                {step === 0 ? "Doğrula" : step < STEPS.length - 1 ? "Devam" : "Kurulumu tamamla"}
              </Button>
            </div>
          </form>
        </div>
      </section>

      <aside className="basalt-wall decor relative hidden flex-col justify-center p-12 lg:flex" aria-label="Kurulum adımları">
        <p className="mb-6 font-heading text-2xl font-bold text-white">opencourse kurulumu</p>
        <ol className="space-y-3">
          {STEPS.map((s, i) => (
            <li key={s.title} aria-current={i === step ? "step" : undefined} className={cn("flex items-center gap-3 text-white/60", i === step && "text-white", i < step && "text-white/85")}>
              <span className={cn("flex size-8 items-center justify-center rounded-full border border-white/30 text-sm font-semibold", i === step && "border-white bg-white text-basalt", i < step && "border-vine bg-vine text-white")}>
                {i < step ? <Check className="size-4" aria-hidden /> : i + 1}
              </span>
              <span className="font-medium">{s.title}</span>
              {i < step && <span className="sr-only">(tamamlandı)</span>}
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
}
