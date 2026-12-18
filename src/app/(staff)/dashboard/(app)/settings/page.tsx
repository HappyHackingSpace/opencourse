import Link from "next/link";
import { and, asc, desc, eq, gte, isNull, like, lte, or } from "drizzle-orm";
import { Plus } from "lucide-react";
import { db, schema } from "@/db";
import type { RequirementKind, RequirementLevel, RuleScope } from "@/db/schema";
import { requireStaff, type StaffUser } from "@/server/auth";
import { getSettings, logoSrc } from "@/lib/site";
import { ROLE_LABEL } from "@/components/panel/nav";
import { PageHeader } from "@/components/panel/page-header";
import { ActionForm, SubmitButton } from "@/components/panel/admin/action-form";
import { EmptyState, Field, checkCls, inputCls, selectCls, textareaCls } from "@/components/panel/admin/field";
import { LangFields } from "@/components/panel/admin/lang-tabs";
import { ServiceRows, TemplateEditor } from "@/components/panel/admin/settings/client-bits";
import { UsersTable } from "@/components/panel/admin/settings/users-table";
import { MIN_PASSWORD_LENGTH } from "@/server/password";
import { StatusPill } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  deleteRule, resetPassword, resetTemplate, saveCategory, saveRule, saveCenter, saveDirectorate, saveGeneral, saveInstructor, saveLogoAction, saveTemplate, saveUser, setPassword,
} from "./actions";

export const metadata = { title: "Ayarlar" };

type SP = { tab?: string; id?: string; u?: string; e?: string; from?: string; to?: string; kind?: string };

const TABS = [
  { k: "users", label: "Kullanıcılar", admin: false },
  { k: "instructors", label: "Eğitmenler", admin: false },
  { k: "templates", label: "SMS şablonları", admin: false },
  { k: "requirements", label: "Kayıt koşulları", admin: false },
  { k: "directorates", label: "Müdürlükler", admin: true },
  { k: "centers", label: "Merkezler", admin: true },
  { k: "categories", label: "Kategoriler", admin: true },
  { k: "general", label: "Genel ayarlar", admin: true },
  { k: "audit", label: "İşlem kaydı", admin: true },
] as const;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff(["admin", "manager"]);
  const sp = await searchParams;
  const isAdmin = user.role === "admin";
  const tabs = TABS.filter((t) => isAdmin || !t.admin);
  const tab = tabs.find((t) => t.k === sp.tab)?.k ?? tabs[0].k;

  return (
    <div>
      <PageHeader
        title="Ayarlar"
        description={isAdmin ? "Müdürlük, merkez, kategori, kullanıcı ve SMS tanımları; işlem kaydı." : `${user.directorate?.nameTr ?? ""} kullanıcıları, eğitmenleri ve SMS şablonları.`}
      />
      <nav aria-label="Ayar bölümleri" className="mb-6 flex gap-1 overflow-x-auto border-b">
        {tabs.map((t) => (
          <Link
            key={t.k}
            href={`/dashboard/settings?tab=${t.k}`}
            aria-current={t.k === tab ? "page" : undefined}
            className="relative shrink-0 px-3 py-2.5 text-sm font-medium whitespace-nowrap text-muted-foreground hover:text-foreground aria-[current=page]:text-foreground after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:bg-primary after:opacity-0 aria-[current=page]:after:opacity-100"
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {tab === "users" && <Users user={user} sp={sp} />}
      {tab === "instructors" && <Instructors user={user} sp={sp} />}
      {tab === "templates" && <Templates user={user} sp={sp} />}
      {tab === "requirements" && <Requirements user={user} sp={sp} />}
      {tab === "directorates" && isAdmin && <Directorates sp={sp} />}
      {tab === "centers" && isAdmin && <Centers sp={sp} />}
      {tab === "categories" && isAdmin && <Categories sp={sp} />}
      {tab === "general" && isAdmin && <General />}
      {tab === "audit" && isAdmin && <Audit sp={sp} />}
    </div>
  );
}

// ---- Layout helpers ------------------------------------------------------------------------------

function MasterDetail({ list, detail }: { list: React.ReactNode; detail: React.ReactNode }) {
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_480px]">
      <div className="min-w-0">{list}</div>
      <div className="xl:sticky xl:top-6 xl:self-start">{detail}</div>
    </div>
  );
}

function EditorCard({ title, children, closeHref }: { title: string; children: React.ReactNode; closeHref: string }) {
  return (
    <section className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60">
      <div className="flex items-center justify-between border-b px-5 py-3.5">
        <h2 className="font-heading text-base font-semibold">{title}</h2>
        <Link href={closeHref} className="text-sm text-muted-foreground hover:text-foreground">Kapat</Link>
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function Hint({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">{children}</div>;
}

function NewButton({ href, label }: { href: string; label: string }) {
  return (
    <Button render={<Link href={href} />} size="lg">
      <Plus /> {label}
    </Button>
  );
}

const rowLink = (active: boolean) =>
  cn("block px-4 py-3 hover:bg-muted/50", active && "bg-accent/60 shadow-[inset_3px_0_0_var(--vine)]");

// ---- Users -------------------------------------------------------------------------------------

async function Users({ user, sp }: { user: StaffUser; sp: SP }) {
  const isAdmin = user.role === "admin";
  const [users, directorates, instructors] = await Promise.all([
    db
      .select({ u: schema.users, dir: schema.directorates.shortTr })
      .from(schema.users)
      .leftJoin(schema.directorates, eq(schema.directorates.id, schema.users.directorateId))
      .where(isAdmin ? undefined : eq(schema.users.directorateId, user.directorateId ?? -1))
      .orderBy(asc(schema.users.role), asc(schema.users.fullName)),
    db.select().from(schema.directorates).orderBy(asc(schema.directorates.sortOrder)),
    db
      .select()
      .from(schema.instructors)
      .where(isAdmin ? undefined : eq(schema.instructors.directorateId, user.directorateId ?? -1))
      .orderBy(asc(schema.instructors.fullName)),
  ]);
  const editing = sp.id === "new" ? null : users.find((x) => String(x.u.id) === sp.id)?.u;
  const showForm = sp.id === "new" || !!editing;
  const editable = (u: typeof schema.users.$inferSelect) => isAdmin || (["staff", "instructor"].includes(u.role) && u.directorateId === user.directorateId);
  const roles = isAdmin ? (Object.keys(ROLE_LABEL) as (keyof typeof ROLE_LABEL)[]) : (["staff", "instructor"] as const);

  return (
    <MasterDetail
      list={
        <>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm text-muted-foreground">{users.length} kullanıcı</p>
            <NewButton href="/dashboard/settings?tab=users&id=new" label="Yeni kullanıcı" />
          </div>
          <UsersTable
            currentId={sp.id}
            rows={users.map(({ u, dir }) => ({
              id: u.id,
              fullName: u.fullName,
              username: u.username,
              role: ROLE_LABEL[u.role],
              directorate: dir ?? "Tümü",
              lastLogin: u.lastLoginAt ? u.lastLoginAt.toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Istanbul" }) : "Hiç",
              active: u.active,
              editable: editable(u),
              self: u.id === user.id,
            }))}
          />
        </>
      }
      detail={
        showForm ? (
          <EditorCard title={editing ? editing.fullName : "Yeni kullanıcı"} closeHref="/dashboard/settings?tab=users">
            <ActionForm action={saveUser} className="space-y-4" key={sp.id}>
              {editing && <input type="hidden" name="id" value={editing.id} />}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Ad soyad" htmlFor="fullName">
                  <input id="fullName" name="fullName" required defaultValue={editing?.fullName} className={inputCls} />
                </Field>
                <Field label="Kullanıcı adı" htmlFor="username">
                  <input id="username" name="username" required defaultValue={editing?.username} className={inputCls} placeholder="ad.soyad" autoComplete="off" />
                </Field>
                <Field label="Rol" htmlFor="role">
                  <select id="role" name="role" defaultValue={editing?.role ?? "staff"} className={selectCls}>
                    {roles.map((r) => (
                      <option key={r} value={r}>{ROLE_LABEL[r]}</option>
                    ))}
                  </select>
                </Field>
                {isAdmin ? (
                  <Field label="Müdürlük" htmlFor="directorateId" hint="Sistem yöneticisi ve üst yönetim için boş bırakın.">
                    <select id="directorateId" name="directorateId" defaultValue={editing?.directorateId ?? ""} className={selectCls}>
                      <option value="">Yok (tüm müdürlükler)</option>
                      {directorates.map((d) => (
                        <option key={d.id} value={d.id}>{d.nameTr}</option>
                      ))}
                    </select>
                  </Field>
                ) : (
                  <Field label="Müdürlük">
                    <p className="flex h-9 items-center text-sm text-muted-foreground">{user.directorate?.shortTr}</p>
                  </Field>
                )}
                <Field label="Cep telefonu" htmlFor="phone" hint="Girişte SMS kodu bu numaraya gider.">
                  <input id="phone" name="phone" required defaultValue={editing?.phone ?? ""} inputMode="tel" className={inputCls} placeholder="05XX XXX XX XX" />
                </Field>
                <Field label="Eğitmen kaydı" htmlFor="instructorId" hint="Yalnız eğitmen rolü için.">
                  <select id="instructorId" name="instructorId" defaultValue={editing?.instructorId ?? ""} className={selectCls}>
                    <option value="">Seçilmedi</option>
                    {instructors.map((i) => (
                      <option key={i.id} value={i.id}>{i.fullName}{i.branches ? ` (${i.branches})` : ""}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="active" defaultChecked={editing?.active ?? true} className={checkCls} /> Hesap aktif
              </label>
              {!editing && <p className="text-xs text-muted-foreground">Kayıttan sonra geçici bir parola üretilir ve bir kez gösterilir.</p>}
              <div className="flex justify-end border-t pt-4">
                <SubmitButton size="lg">{editing ? "Kaydet" : "Kullanıcıyı oluştur"}</SubmitButton>
              </div>
            </ActionForm>
            {editing && editing.id === user.id && (
              <p className="mt-4 rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">
                Kendi parolanızı <Link href="/dashboard/account" className="font-medium text-foreground underline underline-offset-2">Hesabım</Link> sayfasından değiştirin.
              </p>
            )}
            {editing && editing.id !== user.id && (
              <section aria-labelledby="parola-baslik" className="mt-4 space-y-3 rounded-xl bg-muted/60 p-4">
                <h3 id="parola-baslik" className="text-sm font-semibold">Parola</h3>
                <ActionForm action={setPassword} resetOnSuccess className="space-y-3" key={`pw-${editing.id}`}>
                  <input type="hidden" name="id" value={editing.id} />
                  <input type="text" name="username" autoComplete="off" defaultValue={editing.username} hidden readOnly />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Yeni parola" htmlFor="new-password" hint={`En az ${MIN_PASSWORD_LENGTH} karakter.`}>
                      <input id="new-password" name="password" type="password" required minLength={MIN_PASSWORD_LENGTH} maxLength={128} autoComplete="new-password" className={inputCls} />
                    </Field>
                    <Field label="Yeni parola (tekrar)" htmlFor="new-password2">
                      <input id="new-password2" name="password2" type="password" required minLength={MIN_PASSWORD_LENGTH} maxLength={128} autoComplete="new-password" className={inputCls} />
                    </Field>
                  </div>
                  <div className="flex justify-end">
                    <SubmitButton size="sm">Parolayı değiştir</SubmitButton>
                  </div>
                </ActionForm>
                <ActionForm action={resetPassword} confirm="Parola sıfırlansın mı? Kullanıcının açık oturumları kapanır." className="flex items-center justify-between gap-3 border-t border-border/70 pt-3">
                  <input type="hidden" name="id" value={editing.id} />
                  <p className="text-xs text-muted-foreground">Ya da sistem güçlü bir geçici parola üretsin; bir kez gösterilir.</p>
                  <SubmitButton variant="outline" size="sm">Geçici parola üret</SubmitButton>
                </ActionForm>
                <p className="text-xs text-muted-foreground">İki yolda da kullanıcının açık oturumları kapanır.</p>
              </section>
            )}
          </EditorCard>
        ) : (
          <Hint>Düzenlemek için listeden bir kullanıcı seçin ya da yeni kullanıcı ekleyin. Her personel yalnız kendi müdürlüğünün verisini görür.</Hint>
        )
      }
    />
  );
}

// ---- Instructors ---------------------------------------------------------------------------------

async function Instructors({ user, sp }: { user: StaffUser; sp: SP }) {
  const isAdmin = user.role === "admin";
  const [list, directorates] = await Promise.all([
    db
      .select({ i: schema.instructors, dir: schema.directorates.shortTr })
      .from(schema.instructors)
      .innerJoin(schema.directorates, eq(schema.directorates.id, schema.instructors.directorateId))
      .where(isAdmin ? undefined : eq(schema.instructors.directorateId, user.directorateId ?? -1))
      .orderBy(asc(schema.instructors.fullName)),
    db.select().from(schema.directorates),
  ]);
  const editing = list.find((x) => String(x.i.id) === sp.id)?.i;
  const showForm = sp.id === "new" || !!editing;
  return (
    <MasterDetail
      list={
        <>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm text-muted-foreground">{list.length} eğitmen</p>
            <NewButton href="/dashboard/settings?tab=instructors&id=new" label="Yeni eğitmen" />
          </div>
          <ul className="divide-y rounded-2xl bg-card shadow-soft ring-1 ring-border/60">
            {list.map(({ i, dir }) => (
              <li key={i.id}>
                <Link href={`/dashboard/settings?tab=instructors&id=${i.id}`} className={rowLink(String(i.id) === sp.id)}>
                  <span className="flex items-center justify-between gap-3">
                    <span className="font-medium">{i.fullName}</span>
                    <span className="text-xs text-muted-foreground">{i.showOnSite ? "Sitede görünür" : "Sitede gizli"}</span>
                  </span>
                  <span className="block text-sm text-muted-foreground">{[dir, i.branches].filter(Boolean).join(" · ")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      }
      detail={
        showForm ? (
          <EditorCard title={editing ? editing.fullName : "Yeni eğitmen"} closeHref="/dashboard/settings?tab=instructors">
            <ActionForm action={saveInstructor} className="space-y-4" key={sp.id}>
              {editing && <input type="hidden" name="id" value={editing.id} />}
              <Field label="Ad soyad" htmlFor="fullName">
                <input id="fullName" name="fullName" required defaultValue={editing?.fullName} className={inputCls} />
              </Field>
              <Field label="Branşlar" htmlFor="branches">
                <input id="branches" name="branches" defaultValue={editing?.branches ?? ""} className={inputCls} placeholder="ör. Satranç, Akıl-Zeka" />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                {isAdmin && (
                  <Field label="Müdürlük" htmlFor="directorateId">
                    <select id="directorateId" name="directorateId" defaultValue={editing?.directorateId ?? ""} className={selectCls} required>
                      <option value="">Seçin</option>
                      {directorates.map((d) => (
                        <option key={d.id} value={d.id}>{d.nameTr}</option>
                      ))}
                    </select>
                  </Field>
                )}
                <Field label="Telefon" htmlFor="phone" hint="Yalnız panelde görünür.">
                  <input id="phone" name="phone" defaultValue={editing?.phone ?? ""} className={inputCls} inputMode="tel" />
                </Field>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="showOnSite" defaultChecked={editing?.showOnSite ?? true} className={checkCls} /> Adı sitede görünsün
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="photoConsent" defaultChecked={editing?.photoConsent ?? false} className={checkCls} /> Fotoğrafının yayınlanmasına rıza verdi
              </label>
              <div className="flex justify-end border-t pt-4">
                <SubmitButton size="lg">Kaydet</SubmitButton>
              </div>
            </ActionForm>
          </EditorCard>
        ) : (
          <Hint>Eğitmenler gruplara Kurslar ve gruplar ekranından atanır. Eğitmen girişi için Kullanıcılar sekmesinde eğitmen rolüyle hesap açın.</Hint>
        )
      }
    />
  );
}

// ---- SMS templates --------------------------------------------------------------------------------

async function Templates({ user, sp }: { user: StaffUser; sp: SP }) {
  const isAdmin = user.role === "admin";
  const dirs = await db.select().from(schema.directorates).orderBy(asc(schema.directorates.sortOrder));
  // Admin edits defaults, or a chosen directorate's overrides; managers only their own.
  const targetDir = isAdmin ? (sp.e ? Number(sp.e) : null) : user.directorateId;
  const all = await db
    .select()
    .from(schema.smsTemplates)
    .where(targetDir ? or(isNull(schema.smsTemplates.directorateId), eq(schema.smsTemplates.directorateId, targetDir)) : isNull(schema.smsTemplates.directorateId));
  const defaults = all.filter((t) => t.directorateId == null).sort((a, b) => a.id - b.id);
  const overrides = new Map(all.filter((t) => t.directorateId != null).map((t) => [t.key, t]));

  return (
    <div className="max-w-4xl space-y-4">
      {isAdmin && (
        <form className="flex flex-wrap items-end gap-3" action="/dashboard/settings">
          <input type="hidden" name="tab" value="sablonlar" />
          <Field label="Düzenlenen" htmlFor="e">
            <select id="e" name="e" defaultValue={sp.e ?? ""} className={cn(selectCls, "w-72")}>
              <option value="">Varsayılan şablonlar (tüm müdürlükler)</option>
              {dirs.map((d) => (
                <option key={d.id} value={d.id}>{d.nameTr} özel şablonları</option>
              ))}
            </select>
          </Field>
          <Button type="submit" variant="secondary" size="lg">Göster</Button>
        </form>
      )}
      <p className="text-sm text-muted-foreground">
        {targetDir
          ? "Müdürlüğe özel şablon kaydedilirse onun yerine kullanılır; varsayılana her zaman dönebilirsiniz."
          : "Bu metinler müdürlükler özel şablon kaydetmedikçe kullanılır."}{" "}
        Süslü parantezli alanlar gönderimde kişinin bilgileriyle dolar.
      </p>
      {defaults.map((t) => {
        const ov = overrides.get(t.key);
        return (
          <section key={t.key} className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-heading font-semibold">{t.name}</h3>
              {targetDir ? (
                <StatusPill tone={ov ? "grape" : "closed"}>{ov ? "Müdürlüğe özel" : "Varsayılan kullanılıyor"}</StatusPill>
              ) : null}
            </div>
            <ActionForm action={saveTemplate} className="space-y-3">
              <input type="hidden" name="key" value={t.key} />
              {targetDir && <input type="hidden" name="directorateId" value={targetDir} />}
              <TemplateEditor name="body" defaultValue={(ov ?? t).body} />
              <div className="flex justify-end gap-2">
                <SubmitButton size="sm">Kaydet</SubmitButton>
              </div>
            </ActionForm>
            {ov && (
              <ActionForm action={resetTemplate} className="mt-2 flex justify-end" confirm="Özel şablon silinip varsayılana dönülsün mü?">
                <input type="hidden" name="id" value={ov.id} />
                <SubmitButton size="sm" variant="ghost">Varsayılana dön</SubmitButton>
              </ActionForm>
            )}
          </section>
        );
      })}
    </div>
  );
}

// ---- Directorates ----------------------------------------------------------------------------------

async function Directorates({ sp }: { sp: SP }) {
  const [list, users] = await Promise.all([
    db.select().from(schema.directorates).orderBy(asc(schema.directorates.sortOrder)),
    db.select().from(schema.users).where(eq(schema.users.role, "manager")),
  ]);
  const editing = list.find((d) => String(d.id) === sp.id);
  const showForm = sp.id === "new" || !!editing;
  return (
    <MasterDetail
      list={
        <>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm text-muted-foreground">Yeni müdürlük (ör. Sağlık) kod değişikliği olmadan buradan eklenir.</p>
            <NewButton href="/dashboard/settings?tab=directorates&id=new" label="Yeni müdürlük" />
          </div>
          <ul className="divide-y rounded-2xl bg-card shadow-soft ring-1 ring-border/60">
            {list.map((d) => (
              <li key={d.id}>
                <Link href={`/dashboard/settings?tab=directorates&id=${d.id}`} className={rowLink(String(d.id) === sp.id)}>
                  <span className="flex items-center gap-3">
                    <span aria-hidden className="size-3 rounded-full" style={{ background: d.color ?? "var(--vine)" }} />
                    <span className="flex-1 font-medium">{d.nameTr}</span>
                    <span className="font-mono text-xs text-muted-foreground">{d.code}</span>
                    {!d.active && <StatusPill tone="closed">Pasif</StatusPill>}
                  </span>
                  {(!d.nameKmr || !d.nameZza) && <span className="mt-0.5 block pl-6 text-xs text-status-wait">Kürtçe ad eksik</span>}
                </Link>
              </li>
            ))}
          </ul>
        </>
      }
      detail={
        showForm ? (
          <EditorCard title={editing ? editing.nameTr : "Yeni müdürlük"} closeHref="/dashboard/settings?tab=directorates">
            <ActionForm action={saveDirectorate} className="space-y-4" key={sp.id}>
              {editing && <input type="hidden" name="id" value={editing.id} />}
              <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
                <Field label="Kod" htmlFor="code" hint="Büyük harf, ör. SAGLIK">
                  <input id="code" name="code" required defaultValue={editing?.code} className={cn(inputCls, "font-mono uppercase")} />
                </Field>
                <Field label="Renk" htmlFor="color">
                  <input id="color" type="color" name="color" defaultValue={editing?.color ?? "#2f6b3a"} className="h-9 w-full rounded-lg border border-input bg-card p-1" />
                </Field>
              </div>
              <LangFields base="name" label="Ad" values={{ Tr: editing?.nameTr, Kmr: editing?.nameKmr, Zza: editing?.nameZza }} />
              <LangFields base="short" label="Kısa ad" values={{ Tr: editing?.shortTr, Kmr: editing?.shortKmr, Zza: editing?.shortZza }} />
              <LangFields base="about" label="Tanıtım metni" multiline values={{ Tr: editing?.aboutTr, Kmr: editing?.aboutKmr, Zza: editing?.aboutZza }} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Telefon" htmlFor="phone">
                  <input id="phone" name="phone" defaultValue={editing?.phone ?? ""} className={inputCls} />
                </Field>
                <Field label="Sorumlu kullanıcı" htmlFor="responsibleUserId">
                  <select id="responsibleUserId" name="responsibleUserId" defaultValue={editing?.responsibleUserId ?? ""} className={selectCls}>
                    <option value="">Seçilmedi</option>
                    {users.filter((u) => !editing || u.directorateId === editing.id).map((u) => (
                      <option key={u.id} value={u.id}>{u.fullName}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <ServiceRows initial={editing?.services ?? []} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="active" defaultChecked={editing?.active ?? true} className={checkCls} /> Aktif (sitede görünür)
              </label>
              <div className="flex justify-end border-t pt-4">
                <SubmitButton size="lg">Kaydet</SubmitButton>
              </div>
            </ActionForm>
          </EditorCard>
        ) : (
          <Hint>Müdürlük sayfasının içeriği (tanıtım, hizmet kutucukları) buradan düzenlenir.</Hint>
        )
      }
    />
  );
}

// ---- Centers ----------------------------------------------------------------------------------------

async function Centers({ sp }: { sp: SP }) {
  const [list, dirs, settings] = await Promise.all([
    db
      .select({ c: schema.centers, dir: schema.directorates.shortTr })
      .from(schema.centers)
      .leftJoin(schema.directorates, eq(schema.directorates.id, schema.centers.directorateId))
      .orderBy(asc(schema.centers.name)),
    db.select().from(schema.directorates),
    getSettings(),
  ]);
  const editing = list.find((x) => String(x.c.id) === sp.id)?.c;
  const showForm = sp.id === "new" || !!editing;
  return (
    <MasterDetail
      list={
        <>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm text-muted-foreground">{list.length} merkez</p>
            <NewButton href="/dashboard/settings?tab=centers&id=new" label="Yeni merkez" />
          </div>
          <ul className="divide-y rounded-2xl bg-card shadow-soft ring-1 ring-border/60">
            {list.map(({ c, dir }) => (
              <li key={c.id}>
                <Link href={`/dashboard/settings?tab=centers&id=${c.id}`} className={rowLink(String(c.id) === sp.id)}>
                  <span className="flex items-center gap-3">
                    <span className="flex-1 font-medium">{c.name}</span>
                    {!c.active && <StatusPill tone="closed">Pasif</StatusPill>}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {[dir ?? "Müdürlük yok", c.openHours, c.address ? null : "adres eksik", c.lat ? null : "konum eksik"].filter(Boolean).join(" · ")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      }
      detail={
        showForm ? (
          <EditorCard title={editing ? editing.name : "Yeni merkez"} closeHref="/dashboard/settings?tab=centers">
            <ActionForm action={saveCenter} className="space-y-4" key={sp.id}>
              {editing && <input type="hidden" name="id" value={editing.id} />}
              <div className="grid gap-4 sm:grid-cols-[140px_1fr]">
                <Field label="Kod" htmlFor="code">
                  <input id="code" name="code" required defaultValue={editing?.code} className={cn(inputCls, "font-mono uppercase")} />
                </Field>
                <Field label="Ad" htmlFor="name">
                  <input id="name" name="name" required defaultValue={editing?.name} className={inputCls} />
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Müdürlük" htmlFor="directorateId">
                  <select id="directorateId" name="directorateId" defaultValue={editing?.directorateId ?? ""} className={selectCls}>
                    <option value="">Netleşmedi</option>
                    {dirs.map((d) => (
                      <option key={d.id} value={d.id}>{d.nameTr}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Mahalle" htmlFor="neighborhood">
                  <select id="neighborhood" name="neighborhood" defaultValue={editing?.neighborhood ?? ""} className={selectCls}>
                    <option value="">Seçin</option>
                    {settings.neighborhoods.map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label="Adres" htmlFor="address">
                <textarea id="address" name="address" rows={2} defaultValue={editing?.address ?? ""} className={textareaCls} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Enlem" htmlFor="lat" hint="OpenStreetMap'te merkeze sağ tıklayıp koordinatı alın.">
                  <input id="lat" name="lat" inputMode="decimal" defaultValue={editing?.lat ?? ""} className={inputCls} placeholder="37.9" />
                </Field>
                <Field label="Boylam" htmlFor="lng">
                  <input id="lng" name="lng" inputMode="decimal" defaultValue={editing?.lng ?? ""} className={inputCls} placeholder="40.2" />
                </Field>
                <Field label="Telefon" htmlFor="phone">
                  <input id="phone" name="phone" defaultValue={editing?.phone ?? ""} className={inputCls} />
                </Field>
                <Field label="Çalışma saatleri" htmlFor="openHours">
                  <input id="openHours" name="openHours" defaultValue={editing?.openHours ?? ""} className={inputCls} placeholder="Hafta içi 08.00-17.00" />
                </Field>
              </div>
              <Field label="Erişilebilirlik notu" htmlFor="accessibilityNote">
                <input id="accessibilityNote" name="accessibilityNote" defaultValue={editing?.accessibilityNote ?? ""} className={inputCls} placeholder="ör. Rampa var, asansör yok" />
              </Field>
              <Field label="Kurs dışı hizmetler" htmlFor="services" hint="Her satıra bir hizmet (ör. Kütüphane, Oyun odası).">
                <textarea id="services" name="services" rows={3} defaultValue={(editing?.services ?? []).join("\n")} className={textareaCls} />
              </Field>
              <Field label="İç not" htmlFor="note">
                <input id="note" name="note" defaultValue={editing?.note ?? ""} className={inputCls} />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="active" defaultChecked={editing?.active ?? true} className={checkCls} /> Aktif (sitede görünür)
              </label>
              <div className="flex justify-end border-t pt-4">
                <SubmitButton size="lg">Kaydet</SubmitButton>
              </div>
            </ActionForm>
          </EditorCard>
        ) : (
          <Hint>Merkez kartlarında adres, telefon, çalışma saatleri ve harita gösterilir. Konumu olmayan merkezlerde harita görünmez.</Hint>
        )
      }
    />
  );
}

// ---- Categories -----------------------------------------------------------------------------------

async function Categories({ sp }: { sp: SP }) {
  const list = await db.select().from(schema.categories).orderBy(asc(schema.categories.sortOrder));
  const editing = list.find((c) => String(c.id) === sp.id);
  const showForm = sp.id === "new" || !!editing;
  return (
    <MasterDetail
      list={
        <>
          <div className="mb-3 flex justify-end">
            <NewButton href="/dashboard/settings?tab=categories&id=new" label="Yeni kategori" />
          </div>
          <ul className="divide-y rounded-2xl bg-card shadow-soft ring-1 ring-border/60">
            {list.map((c) => (
              <li key={c.id}>
                <Link href={`/dashboard/settings?tab=categories&id=${c.id}`} className={rowLink(String(c.id) === sp.id)}>
                  <span className="flex items-center gap-3">
                    <span className="w-6 text-right text-xs text-muted-foreground tabular-nums">{c.sortOrder}</span>
                    <span className="flex-1 font-medium">{c.nameTr}</span>
                    <span className="text-sm text-muted-foreground">{[c.nameKmr, c.nameZza].filter(Boolean).join(" / ")}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      }
      detail={
        showForm ? (
          <EditorCard title={editing ? editing.nameTr : "Yeni kategori"} closeHref="/dashboard/settings?tab=categories">
            <ActionForm action={saveCategory} className="space-y-4" key={sp.id}>
              {editing && <input type="hidden" name="id" value={editing.id} />}
              <LangFields base="name" label="Ad" values={{ Tr: editing?.nameTr, Kmr: editing?.nameKmr, Zza: editing?.nameZza }} />
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Kısa ad (adres)" htmlFor="slug" hint="Boşsa addan üretilir.">
                  <input id="slug" name="slug" defaultValue={editing?.slug ?? ""} className={inputCls} />
                </Field>
                <Field label="Simge" htmlFor="icon" hint="lucide adı">
                  <input id="icon" name="icon" defaultValue={editing?.icon ?? "sparkles"} className={inputCls} />
                </Field>
                <Field label="Sıra" htmlFor="sortOrder">
                  <input id="sortOrder" type="number" name="sortOrder" defaultValue={editing?.sortOrder ?? list.length} className={inputCls} />
                </Field>
              </div>
              <div className="flex justify-end border-t pt-4">
                <SubmitButton size="lg">Kaydet</SubmitButton>
              </div>
            </ActionForm>
          </EditorCard>
        ) : (
          <Hint>Kategoriler anasayfadaki kutucuklarda ve kurs filtrelerinde sırayla görünür.</Hint>
        )
      }
    />
  );
}

// ---- Registration rules -----------------------------------------------------------------------------

const RULE_KINDS: { k: RequirementKind; title: string; text: string; textLabel?: string; textHint?: string }[] = [
  {
    k: "health",
    title: "Sağlık beyanı",
    text: "Başvuran beyan metnini okuyup onaylar; isterse bilinmesi gereken bir rahatsızlığını yazar. Bu bilgiyi kurs sorumluları ve eğitmen görür.",
    textLabel: "Beyan metni (isteğe bağlı)",
    textHint: "Başvuranın okuyup onaylayacağı metin. Boş bırakılırsa kısa, genel bir beyan gösterilir. Paragrafları boş satırla ayırın.",
  },
  {
    k: "contact",
    title: "Acil durumda aranacak kişi",
    text: "18 yaş ve üstü başvurandan bir yakınının adı, yakınlığı ve telefonu istenir. 18 yaş altında veli bilgisi zaten her kursta istenir.",
  },
  {
    k: "documents",
    title: "Belgeler",
    text: "Başvuran PDF ya da fotoğraf yükler, en çok 3 dosya. Belgeleri yalnız ilgili müdürlüğün personeli açabilir.",
    textLabel: "Hangi belgeler isteniyor? (isteğe bağlı)",
    textHint: "Başvuru formunda gösterilir, ör. öğrenci belgesi ya da sağlık raporu.",
  },
];
const LEVEL_TR: Record<RequirementLevel, string> = { required: "Zorunlu", optional: "İsteğe bağlı" };

async function Requirements({ user, sp }: { user: StaffUser; sp: SP }) {
  const isAdmin = user.role === "admin";
  const mine = isAdmin ? undefined : (user.directorateId ?? -1);
  const [rules, directorates, categories, centers, courses] = await Promise.all([
    db.select().from(schema.requirementRules).orderBy(asc(schema.requirementRules.id)),
    db.select().from(schema.directorates).orderBy(asc(schema.directorates.sortOrder)),
    db.select().from(schema.categories).orderBy(asc(schema.categories.sortOrder)),
    db.select().from(schema.centers).orderBy(asc(schema.centers.name)),
    db.select().from(schema.courses).orderBy(asc(schema.courses.nameTr)),
  ]);
  const dirName = new Map(directorates.map((d) => [d.id, d.shortTr || d.nameTr]));
  const label = (r: { scope: RuleScope; scopeId: number | null }) => {
    const id = r.scopeId;
    switch (r.scope) {
      case "all":
        return "Tüm kurslar";
      case "directorate":
        return `Müdürlük: ${directorates.find((d) => d.id === id)?.nameTr ?? "silinmiş"}`;
      case "category":
        return `Kategori: ${categories.find((c) => c.id === id)?.nameTr ?? "silinmiş"}`;
      case "center":
        return `Merkez: ${centers.find((c) => c.id === id)?.name ?? "silinmiş"}`;
      case "course": {
        const c = courses.find((x) => x.id === id);
        return c ? `Kurs: ${c.nameTr} (${dirName.get(c.directorateId) ?? ""})` : "Kurs: silinmiş";
      }
    }
  };
  // Managers see every rule, since rules from above also apply to their courses, but edit only their own.
  const canEdit = (r: { scope: RuleScope; scopeId: number | null }) => {
    if (isAdmin) return true;
    if (r.scope === "directorate") return r.scopeId === mine;
    if (r.scope === "center") return centers.find((c) => c.id === r.scopeId)?.directorateId === mine;
    if (r.scope === "course") return courses.find((c) => c.id === r.scopeId)?.directorateId === mine;
    return false;
  };
  const editing = rules.find((r) => String(r.id) === sp.id && canEdit(r));
  const showForm = sp.id === "new" || !!editing;
  const newKind = (RULE_KINDS.find((k) => k.k === sp.kind)?.k ?? "health") as RequirementKind;
  const target = editing ? (editing.scope === "all" ? "all" : `${editing.scope}:${editing.scopeId}`) : "";
  const ownDirs = directorates.filter((d) => isAdmin || d.id === mine);
  const ownCenters = centers.filter((c) => isAdmin || c.directorateId === mine);
  const ownCourses = courses.filter((c) => isAdmin || c.directorateId === mine);

  return (
    <MasterDetail
      list={
        <div className="space-y-6">
          <p className="max-w-prose text-sm text-muted-foreground">
            Başvuru formunda ek olarak ne isteneceğini belirler. Bir kursa birden çok kural uyuyorsa en sıkısı geçerlidir: zorunlu, isteğe
            bağlıdan önce gelir. Metin, en dar kurala göre seçilir: kurs, merkez, kategori, müdürlük, tüm kurslar.
          </p>
          {RULE_KINDS.map((k) => {
            const list = rules.filter((r) => r.kind === k.k);
            return (
              <section key={k.k} aria-labelledby={`rule-${k.k}`} className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60">
                <header className="flex flex-wrap items-start justify-between gap-3 border-b px-4 py-3.5">
                  <div className="min-w-0 max-w-prose">
                    <h2 id={`rule-${k.k}`} className="font-heading text-base font-semibold">{k.title}</h2>
                    <p className="mt-0.5 text-sm text-muted-foreground">{k.text}</p>
                  </div>
                  <Button render={<Link href={`/dashboard/settings?tab=requirements&id=new&kind=${k.k}`} />} variant="outline">
                    <Plus /> Kural ekle
                  </Button>
                </header>
                {list.length === 0 ? (
                  <p className="px-4 py-4 text-sm text-muted-foreground">Kural yok; bu bilgi hiçbir kursta istenmez.</p>
                ) : (
                  <ul className="divide-y">
                    {list.map((r) => {
                      const body = (
                        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="min-w-0 flex-1 font-medium">{label(r)}</span>
                          {r.textTr && <span className="text-xs text-muted-foreground">Özel metin</span>}
                          <StatusPill tone={r.level === "required" ? "wait" : "soon"}>{LEVEL_TR[r.level]}</StatusPill>
                        </span>
                      );
                      return (
                        <li key={r.id}>
                          {canEdit(r) ? (
                            <Link href={`/dashboard/settings?tab=requirements&id=${r.id}`} className={rowLink(String(r.id) === sp.id)}>
                              {body}
                            </Link>
                          ) : (
                            <div className="px-4 py-3" title="Sistem yöneticisi tanımladı">{body}</div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      }
      detail={
        showForm ? (
          <EditorCard title={editing ? "Kuralı düzenle" : "Yeni kural"} closeHref="/dashboard/settings?tab=requirements">
            <ActionForm action={saveRule} className="space-y-5" key={`${sp.id}-${sp.kind}`}>
              {editing && <input type="hidden" name="id" value={editing.id} />}
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Ne istensin?</legend>
                <div className="grid gap-2">
                  {RULE_KINDS.map((k) => (
                    <label key={k.k} className="flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-accent/60 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40">
                      <input type="radio" name="kind" value={k.k} required defaultChecked={(editing?.kind ?? newKind) === k.k} className="size-4 accent-[var(--vine)]" />
                      {k.title}
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Ne kadar zorunlu?</legend>
                <div className="grid grid-cols-2 gap-2">
                  {(["required", "optional"] as const).map((l) => (
                    <label key={l} className="flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-accent/60 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40">
                      <input type="radio" name="level" value={l} required defaultChecked={(editing?.level ?? "required") === l} className="size-4 accent-[var(--vine)]" />
                      {LEVEL_TR[l]}
                    </label>
                  ))}
                </div>
              </fieldset>
              <Field label="Nerede geçerli?" htmlFor="target" hint={isAdmin ? undefined : "Müdürlüğünüz, merkezleri ve kursları için kural ekleyebilirsiniz."}>
                <select id="target" name="target" required defaultValue={target} className={selectCls}>
                  <option value="" disabled>Seçin</option>
                  {isAdmin && <option value="all">Tüm kurslar</option>}
                  <optgroup label="Müdürlük">
                    {ownDirs.map((d) => <option key={d.id} value={`directorate:${d.id}`}>{d.nameTr}</option>)}
                  </optgroup>
                  {isAdmin && (
                    <optgroup label="Kategori (tüm müdürlüklerde)">
                      {categories.map((c) => <option key={c.id} value={`category:${c.id}`}>{c.nameTr}</option>)}
                    </optgroup>
                  )}
                  <optgroup label="Merkez">
                    {ownCenters.map((c) => <option key={c.id} value={`center:${c.id}`}>{c.name}</option>)}
                  </optgroup>
                  <optgroup label="Kurs">
                    {ownCourses.map((c) => (
                      <option key={c.id} value={`course:${c.id}`}>
                        {c.nameTr}{isAdmin ? ` (${dirName.get(c.directorateId) ?? ""})` : ""}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </Field>
              <div className="space-y-1.5">
                <LangFields
                  base="text"
                  label="Metin (isteğe bağlı)"
                  multiline
                  rows={8}
                  optional
                  values={{ Tr: editing?.textTr, Kmr: editing?.textKmr, Zza: editing?.textZza }}
                />
                <p className="text-xs text-muted-foreground">
                  Sağlık beyanında başvuranın onaylayacağı metindir; boşsa kısa, genel bir beyan gösterilir. Belgelerde hangi belgelerin
                  istendiğini yazın. Acil durum kişisinde kullanılmaz. Kürtçe alanlar boşsa Türkçe metin gösterilir.
                </p>
              </div>
              <div className="flex justify-end border-t pt-4">
                <SubmitButton size="lg">Kaydet</SubmitButton>
              </div>
            </ActionForm>
            {editing && (
              <ActionForm action={deleteRule} confirm="Kural silinsin mi? Bu kurala bağlı kurslarda bu bilgi artık istenmez." className="mt-3 flex justify-end">
                <input type="hidden" name="id" value={editing.id} />
                <SubmitButton variant="ghost" className="text-destructive">Kuralı sil</SubmitButton>
              </ActionForm>
            )}
          </EditorCard>
        ) : (
          <Hint>
            Örnek: spor kurslarında sağlık beyanını zorunlu yapmak için Sağlık beyanı altında Kural ekle&apos;ye basın, Zorunlu&apos;yu ve
            Spor kategorisini ya da ilgili müdürlüğü seçin, beyan metnini yapıştırın.
          </Hint>
        )
      }
    />
  );
}

// ---- General ----------------------------------------------------------------------------------------

async function General() {
  const s = await getSettings();
  const cap = (v: Partial<Record<"tr" | "kmr" | "zza", string>>) => ({ Tr: v.tr, Kmr: v.kmr, Zza: v.zza });
  return (
    <div className="max-w-3xl space-y-6">
      <section className="rounded-2xl bg-card p-5 shadow-soft ring-1 ring-border/60">
        <h2 className="font-heading text-base font-semibold">Logo</h2>
        <ActionForm action={saveLogoAction} resetOnSuccess className="mt-4 flex flex-wrap items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- the uploaded file, served as is */}
          <img src={logoSrc(s)} alt="Şu anki logo" className="size-16 rounded-xl bg-muted object-contain p-1 ring-1 ring-border/60" />
          <div className="min-w-0 flex-1">
            <label htmlFor="logo" className="text-sm font-medium">Yeni logo</label>
            <input id="logo" name="logo" type="file" accept="image/png,image/jpeg,image/webp" required className="mt-1.5 block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-medium" />
            <p className="mt-1 text-xs text-muted-foreground">PNG, JPEG ya da WebP, en fazla 500 KB. Kare ve şeffaf arka planlı olanı en iyi görünür.</p>
          </div>
          <SubmitButton variant="outline">Logoyu yükle</SubmitButton>
        </ActionForm>
      </section>
      <ActionForm action={saveGeneral} className="space-y-6">
        <section className="space-y-4 rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-5">
          <h2 className="font-heading text-base font-semibold">Kurum</h2>
          <LangFields base="orgName" label="Kurumun adı" values={cap(s.orgName)} />
          <Field label="Kısa ad" htmlFor="orgShortName" hint="Panelde ve raporlarda kullanılır, ör. ilçe ya da il adı.">
            <input id="orgShortName" name="orgShortName" defaultValue={s.orgShortName} className={inputCls} />
          </Field>
          <LangFields base="heroTitle" label="Ana sayfa başlığı (isteğe bağlı)" values={cap(s.heroTitle)} optional />
          <p className="-mt-2 text-xs text-muted-foreground">Boş bırakılırsa &quot;Ücretsiz kurslar&quot; yazar.</p>
        </section>
        <section className="space-y-4 rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-5">
          <h2 className="font-heading text-base font-semibold">Başvuru kuralları</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Kesin kayıt süresi (saat)" htmlFor="defaultConfirmHours" hint="Yeni gruplar için varsayılan">
              <input id="defaultConfirmHours" type="number" min={1} name="defaultConfirmHours" defaultValue={s.defaultConfirmHours} className={inputCls} />
            </Field>
            <Field label="Kişi başı kurs sınırı" htmlFor="defaultMaxCoursesPerPerson" hint="Yeni dönemler için varsayılan">
              <input id="defaultMaxCoursesPerPerson" type="number" min={1} name="defaultMaxCoursesPerPerson" defaultValue={s.defaultMaxCoursesPerPerson} className={inputCls} />
            </Field>
            <Field label="Toplu SMS onay eşiği" htmlFor="bulkSmsApprovalThreshold" hint="Bu sayıdan büyük gönderimler yönetici onayına gider">
              <input id="bulkSmsApprovalThreshold" type="number" min={1} name="bulkSmsApprovalThreshold" defaultValue={s.bulkSmsApprovalThreshold} className={inputCls} />
            </Field>
          </div>
        </section>
        <section className="space-y-4 rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-5">
          <h2 className="font-heading text-base font-semibold">Mahalleler</h2>
          <Field label="Mahalle listesi" htmlFor="neighborhoods" hint="Her satıra bir mahalle. Başvuru formunda ve raporlarda kullanılır.">
            <textarea id="neighborhoods" name="neighborhoods" rows={8} defaultValue={s.neighborhoods.join("\n")} className={textareaCls} />
          </Field>
        </section>
        <section className="space-y-4 rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-5">
          <h2 className="font-heading text-base font-semibold">Site ve saklama</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Ana site adresi" htmlFor="mainSiteUrl">
              <input id="mainSiteUrl" name="mainSiteUrl" type="url" defaultValue={s.mainSiteUrl} className={inputCls} />
            </Field>
            <Field label="Kişisel veri saklama süresi (yıl)" htmlFor="retentionYears" hint="Kurs bitiminden sonra">
              <input id="retentionYears" type="number" min={1} name="retentionYears" defaultValue={s.retentionYears} className={inputCls} />
            </Field>
            <Field label="İletişim telefonu" htmlFor="contactPhone">
              <input id="contactPhone" name="contactPhone" defaultValue={s.contactPhone} className={inputCls} />
            </Field>
            <Field label="İletişim e-postası" htmlFor="contactEmail">
              <input id="contactEmail" type="email" name="contactEmail" defaultValue={s.contactEmail} className={inputCls} />
            </Field>
          </div>
        </section>
        <div className="flex justify-end">
          <SubmitButton size="lg">Ayarları kaydet</SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}

// ---- Audit log --------------------------------------------------------------------------------------

const ACTION_LABEL: Record<string, string> = {
  create: "oluşturdu", update: "güncelledi", delete: "sildi", save: "kaydetti", approve: "onayladı", reject: "reddetti",
  remove: "çıkardı", complete: "tamamladı", issue: "üretti", revoke: "iptal etti", override: "özelleştirdi", reset: "sıfırladı",
  password_reset: "parolasını sıfırladı", password_set: "parolasını değiştirdi", password_change: "kendi parolasını değiştirdi",
  password_change_failed: "parola değiştirmede mevcut parolayı yanlış girdi", activate: "aktif yaptı", deactivate: "pasif yaptı",
  login: "giriş yaptı", desk_register: "masadan kaydetti", applications_export: "Excel'e aktardı", cancel: "iptal etti",
  invite: "davet gönderdi", enroll: "kesin kayıt yaptı", principal: "asil yaptı", lottery: "kura çekti",
};

function Diff({ oldV, newV }: { oldV: string | null; newV: string | null }) {
  const parse = (s: string | null) => {
    try {
      return s ? (JSON.parse(s) as unknown) : null;
    } catch {
      return s;
    }
  };
  const a = parse(oldV);
  const b = parse(newV);
  if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
    const ao = a as Record<string, unknown>;
    const bo = b as Record<string, unknown>;
    const changed = Object.keys(bo).filter((k) => JSON.stringify(ao[k]) !== JSON.stringify(bo[k]));
    if (!changed.length) return <span className="text-muted-foreground">Değişiklik yok</span>;
    return (
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
        {changed.slice(0, 8).map((k) => (
          <div key={k} className="contents">
            <dt className="font-mono text-muted-foreground">{k}</dt>
            <dd className="break-all">
              <span className="text-destructive line-through">{fmtVal(ao[k])}</span> <span className="text-status-open">{fmtVal(bo[k])}</span>
            </dd>
          </div>
        ))}
      </dl>
    );
  }
  const one = b ?? a;
  return one == null ? null : <code className="block max-w-xl truncate text-xs text-muted-foreground">{JSON.stringify(one)}</code>;
}
const fmtVal = (v: unknown) => (v == null || v === "" ? "boş" : typeof v === "string" ? v.slice(0, 80) : JSON.stringify(v).slice(0, 80));

async function Audit({ sp }: { sp: SP }) {
  const users = await db.select({ id: schema.users.id, fullName: schema.users.fullName }).from(schema.users).orderBy(asc(schema.users.fullName));
  const conds = [
    sp.u ? eq(schema.auditLog.userId, Number(sp.u)) : undefined,
    sp.e ? like(schema.auditLog.entity, sp.e) : undefined,
    sp.from ? gte(schema.auditLog.createdAt, new Date(`${sp.from}T00:00:00+03:00`)) : undefined,
    sp.to ? lte(schema.auditLog.createdAt, new Date(`${sp.to}T23:59:59+03:00`)) : undefined,
  ];
  const rows = await db
    .select({ a: schema.auditLog, who: schema.users.fullName })
    .from(schema.auditLog)
    .leftJoin(schema.users, eq(schema.users.id, schema.auditLog.userId))
    .where(and(...conds))
    .orderBy(desc(schema.auditLog.id))
    .limit(200);
  const entities = await db.selectDistinct({ e: schema.auditLog.entity }).from(schema.auditLog);

  return (
    <div className="space-y-4">
      <form action="/dashboard/settings" className="flex flex-wrap items-end gap-3 rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-4">
        <input type="hidden" name="tab" value="kayit" />
        <Field label="Kullanıcı" htmlFor="u">
          <select id="u" name="u" defaultValue={sp.u ?? ""} className={cn(selectCls, "w-56")}>
            <option value="">Tümü</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>{u.fullName}</option>
            ))}
          </select>
        </Field>
        <Field label="Kayıt türü" htmlFor="e">
          <select id="e" name="e" defaultValue={sp.e ?? ""} className={cn(selectCls, "w-48")}>
            <option value="">Tümü</option>
            {entities.map((x) => (
              <option key={x.e} value={x.e}>{x.e}</option>
            ))}
          </select>
        </Field>
        <Field label="Başlangıç" htmlFor="from">
          <input id="from" type="date" name="from" defaultValue={sp.from} className={inputCls} />
        </Field>
        <Field label="Bitiş" htmlFor="to">
          <input id="to" type="date" name="to" defaultValue={sp.to} className={inputCls} />
        </Field>
        <Button type="submit" variant="secondary" size="lg">Süz</Button>
      </form>
      {!rows.length ? (
        <EmptyState title="Bu ölçütlere uyan işlem yok" />
      ) : (
        <div role="region" aria-label="İşlem kaydı" tabIndex={0} className="relative overflow-x-auto rounded-2xl bg-card shadow-soft ring-1 ring-border/60 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50 text-left">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Zaman</th>
                <th className="px-4 py-2.5 font-semibold">Kullanıcı</th>
                <th className="px-4 py-2.5 font-semibold">İşlem</th>
                <th className="px-4 py-2.5 font-semibold">Değişiklik</th>
                <th className="px-4 py-2.5 font-semibold">IP</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ a, who }) => {
                const verb = a.action.split(".").slice(1).join("_") || a.action;
                return (
                  <tr key={a.id} className="border-b align-top last:border-0">
                    <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground tabular-nums">
                      {a.createdAt.toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "medium", timeZone: "Europe/Istanbul" })}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{who ?? (a.userId ? `Silinmiş kullanıcı #${a.userId}` : "Sistem / vatandaş")}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="font-mono text-xs">{a.entity}{a.entityId ? ` #${a.entityId}` : ""}</span>
                      <span className="block text-xs text-muted-foreground">{ACTION_LABEL[verb] ?? a.action}</span>
                    </td>
                    <td className="px-4 py-2.5"><Diff oldV={a.oldValue} newV={a.newValue} /></td>
                    <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">{a.ip ?? ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-muted-foreground">Son 200 işlem gösterilir. Kişisel veriler kayıtta değiştirilmeden saklanır; erişim yalnız sistem yöneticisindedir.</p>
    </div>
  );
}

