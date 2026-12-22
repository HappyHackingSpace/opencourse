import { requireStaff } from "@/server/auth";
import { formatPhone } from "@/domain/phone";
import { MIN_PASSWORD_LENGTH } from "@/server/password";
import { ROLE_LABEL } from "@/components/panel/nav";
import { PageHeader } from "@/components/panel/page-header";
import { ActionForm, SubmitButton } from "@/components/panel/admin/action-form";
import { Field, inputCls } from "@/components/panel/admin/field";
import { changeOwnPassword } from "./actions";

export const metadata = { title: "Hesabım" };

export default async function AccountPage() {
  const me = await requireStaff();
  const facts = [
    ["Ad soyad", me.fullName],
    ["Kullanıcı adı", me.username],
    ["Rol", ROLE_LABEL[me.role]],
    ["Müdürlük", me.directorate?.nameTr ?? "Tüm müdürlükler"],
    ["Cep telefonu", formatPhone(me.phone)],
  ];

  return (
    <div>
      <PageHeader title="Hesabım" description="Hesap bilgileriniz ve parolanız." />
      <div className="grid max-w-4xl gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section aria-labelledby="hesap-bilgi" className="rounded-2xl bg-card p-5 shadow-soft ring-1 ring-border/60">
          <h2 id="hesap-bilgi" className="mb-4 font-heading text-base font-semibold">Hesap bilgileri</h2>
          <dl className="space-y-3 text-sm">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-5 border-t pt-4 text-xs text-muted-foreground">
            Ad, rol ya da telefon değişecekse sistem yöneticinize başvurun. Giriş kodları bu telefona gelir.
          </p>
        </section>

        <section aria-labelledby="hesap-parola" className="rounded-2xl bg-card p-5 shadow-soft ring-1 ring-border/60">
          <h2 id="hesap-parola" className="mb-1 font-heading text-base font-semibold">Parolayı değiştir</h2>
          <p className="mb-4 text-sm text-muted-foreground">Değiştirdiğinizde diğer cihazlardaki oturumlarınız kapanır; bu cihazda açık kalırsınız.</p>
          <ActionForm action={changeOwnPassword} resetOnSuccess className="space-y-4">
            {/* Lets password managers file the new password under the right account. */}
            <input type="text" name="username" autoComplete="username" defaultValue={me.username} hidden readOnly />
            <Field label="Mevcut parola" htmlFor="current">
              <input id="current" name="current" type="password" required autoComplete="current-password" className={inputCls} />
            </Field>
            <Field label="Yeni parola" htmlFor="password" hint={`En az ${MIN_PASSWORD_LENGTH} karakter. Uzun bir cümle hatırlaması kolay ve güçlüdür.`}>
              <input id="password" name="password" type="password" required minLength={MIN_PASSWORD_LENGTH} maxLength={128} autoComplete="new-password" className={inputCls} />
            </Field>
            <Field label="Yeni parola (tekrar)" htmlFor="password2">
              <input id="password2" name="password2" type="password" required minLength={MIN_PASSWORD_LENGTH} maxLength={128} autoComplete="new-password" className={inputCls} />
            </Field>
            <div className="flex justify-end border-t pt-4">
              <SubmitButton size="lg">Parolayı değiştir</SubmitButton>
            </div>
          </ActionForm>
        </section>
      </div>
    </div>
  );
}
