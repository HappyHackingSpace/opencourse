import Image from "next/image";
import { redirect } from "next/navigation";
import { getStaff } from "@/server/auth";
import { needsSetup } from "@/server/setup";
import { showCodesOnScreen } from "@/server/sms";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/server/demo";
import { getSettings, logoSrc, orgNameIn } from "@/lib/site";
import { LoginForm } from "./login-form";

export const metadata = { title: "Giriş" };


export default async function LoginPage({ searchParams }: { searchParams: Promise<{ setup?: string }> }) {
  if (await needsSetup()) redirect("/setup");
  const user = await getStaff();
  if (user) redirect(user.role === "instructor" ? "/dashboard/attendance" : "/dashboard");
  const demo = showCodesOnScreen();
  const settings = await getSettings();

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <section className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-10 flex items-center gap-3">
            <Image src={logoSrc(settings)} alt="" width={48} height={48} priority unoptimized className="size-12 rounded-lg object-contain ring-1 ring-border/60" />
            <div className="leading-tight">
              <p className="font-heading text-lg font-bold">{orgNameIn(settings, "tr")}</p>
              <p className="text-sm text-muted-foreground">Kurs yönetim paneli</p>
            </div>
          </div>
          <h1 className="font-heading text-2xl font-bold tracking-tight">Personel girişi</h1>
          <p className="mt-1.5 mb-8 text-sm text-muted-foreground">
            Parolanızı girin; ardından kayıtlı telefonunuza gelen kodla girişi tamamlayın.
          </p>
          {(await searchParams).setup === "done" && (
            <p role="status" className="mb-6 rounded-lg bg-accent px-3 py-2.5 text-sm">
              Kurulum tamamlandı. Yönetici hesabınızla giriş yapın.
            </p>
          )}
          <LoginForm />
          <p className="mt-10 text-xs text-muted-foreground">
            Parolanızı unuttuysanız sistem yöneticinizle görüşün.
          </p>
        </div>
      </section>
      <aside className="basalt-wall decor relative hidden items-end p-12 lg:flex">
        {demo ? (
          <div className="w-full max-w-md rounded-2xl bg-white/95 p-6 shadow-xl">
            <p className="font-heading text-base font-bold">Demo hesapları</p>
            <p className="mt-1 mb-4 text-sm text-muted-foreground">
              Test modu: SMS gönderilmiyor, kod ekranda görünür. Tüm hesapların parolası <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.8rem]">{DEMO_PASSWORD}</code>
            </p>
            <ul className="divide-y text-sm">
              {DEMO_ACCOUNTS.map(([u, label]) => (
                <li key={u} className="flex items-center justify-between gap-4 py-2">
                  <code className="font-mono text-[0.8rem] font-semibold">{u}</code>
                  <span className="text-right text-muted-foreground">{label}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="max-w-sm font-heading text-3xl leading-tight font-bold text-white">
            Başvurular, yoklama ve SMS tek yerde.
          </p>
        )}
      </aside>
      {demo && (
        <div className="border-t bg-limestone px-6 py-6 lg:hidden">
          <p className="mb-2 text-sm font-semibold">Demo hesapları (parola {DEMO_PASSWORD})</p>
          <ul className="grid gap-1 text-sm">
            {DEMO_ACCOUNTS.map(([u, label]) => (
              <li key={u}>
                <code className="font-mono text-[0.8rem] font-semibold">{u}</code>{" "}
                <span className="text-muted-foreground">{label}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
