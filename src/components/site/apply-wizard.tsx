"use client";
import { CategoryIcon } from "./icons";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { AlertCircle, Check, CheckCircle2, Clock, FileText, FlaskConical, Loader2, MapPin, Paperclip, X } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { fmt } from "@/i18n/fmt";
import { isValidTckn } from "@/domain/tckn";
import { normalizePhone, formatPhone } from "@/domain/phone";
import { ageOn, todayIso } from "@/domain/age";
import { formatDays, formatTimeRange } from "@/domain/format";
import {
  phoneAlreadyVerified,
  sendApplyOtp,
  submitApplication,
  suggestionCards,
  verifyApplyOtp,
  type ApplyResult,
} from "@/app/[locale]/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusPill } from "@/components/status-badge";
import { cn } from "@/lib/utils";
import type { InfoPage } from "@/content/info";
import type { PublicRequirements } from "@/domain/requirements";
import { FILE_ACCEPT, MAX_FILES, acceptFiles, sizeText } from "@/lib/documents";

export type WizardGroup = {
  id: number;
  courseId: number;
  courseName: string;
  theme: { color: string; icon: string };
  label: string | null;
  center: string | null;
  days: number[];
  start: string | null;
  end: string | null;
  ageMin: number | null;
  ageMax: number | null;
  gender: "K" | "E" | "mixed";
  classesStart: string;
  state: "open" | "waitlist" | "closed" | "soon";
  lottery: boolean;
  requirements: PublicRequirements;
  educationReq: string | null;
};


type Identity = {
  tckn: string;
  firstName: string;
  lastName: string;
  birth: string; // dd.mm.yyyy as typed
  gender: "" | "K" | "E";
  gFirst: string;
  gLast: string;
  relation: string;
};
const EMPTY_ID: Identity = { tckn: "", firstName: "", lastName: "", birth: "", gender: "", gFirst: "", gLast: "", relation: "" };

const field =
  "h-12 w-full rounded-xl border border-input bg-card px-3.5 text-base outline-none transition-colors focus:border-ring focus:ring-3 focus:ring-ring/30 aria-invalid:border-destructive";

function toIso(birth: string): string | null {
  const m = birth.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!m) return null;
  const [, d, mo, y] = m;
  const iso = `${y}-${mo}-${d}`;
  const dt = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(dt.getTime()) || dt.getUTCDate() !== Number(d) || dt.getUTCMonth() + 1 !== Number(mo)) return null;
  if (Number(y) < 1900 || iso > todayIso()) return null;
  return iso;
}

function maskBirth(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4, 8)].filter(Boolean).join(".");
}

function Field({
  id,
  label,
  error,
  hint,
  children,
  optional,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  optional?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block font-medium">
        {label}
        {optional && <span className="ml-1 text-sm font-normal text-muted-foreground">({optional})</span>}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-err`} className="flex items-center gap-1.5 text-sm font-medium text-destructive">
          <AlertCircle className="size-4 shrink-0" aria-hidden />
          {error}
        </p>
      )}
    </div>
  );
}

function ChoiceRow({
  name,
  legend,
  hint,
  value,
  onChange,
  error,
}: {
  name: string;
  legend: string;
  hint?: string;
  value: boolean | null;
  onChange: (v: boolean) => void;
  error?: string;
}) {
  const { t } = useI18n();
  return (
    <fieldset className="space-y-2" aria-invalid={!!error}>
      <legend className="font-medium">{legend}</legend>
      {hint && <p className="-mt-1 text-sm text-muted-foreground">{hint}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        {([true, false] as const).map((v) => (
          <label
            key={String(v)}
            className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl bg-card shadow-soft ring-1 ring-border/60 px-3.5 transition-colors has-[:checked]:ring-2 has-[:checked]:ring-vine has-[:checked]:bg-vine-wash has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40"
          >
            <input
              type="radio"
              name={name}
              checked={value === v}
              onChange={() => onChange(v)}
              className="size-5 accent-[var(--vine)]"
            />
            {v ? t.apply.yes : t.apply.no}
          </label>
        ))}
      </div>
      {error && <p className="text-sm font-medium text-destructive">{error}</p>}
    </fieldset>
  );
}

function OtpBoxes({ value, onChange, disabled, label }: { value: string; onChange: (v: string) => void; disabled?: boolean; label: string }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = value.padEnd(6, " ").slice(0, 6).split("");
  const set = (i: number, ch: string) => {
    const arr = value.padEnd(6, " ").split("");
    arr[i] = ch || " ";
    onChange(arr.join("").replace(/\s+$/, "").replace(/\s/g, ""));
  };
  return (
    <div role="group" aria-label={label} className="flex gap-2">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          aria-label={`${label} ${i + 1}`}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={6}
          disabled={disabled}
          value={d.trim()}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "");
            if (v.length > 1) {
              // Pasted or autofilled code: spread it across the boxes.
              onChange(v.slice(0, 6));
              refs.current[Math.min(5, v.length - 1)]?.focus();
              return;
            }
            set(i, v);
            if (v && i < 5) refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !d.trim() && i > 0) refs.current[i - 1]?.focus();
          }}
          className="h-14 w-full min-w-0 rounded-xl border border-input bg-card text-center font-heading text-2xl font-bold outline-none focus:border-ring focus:ring-3 focus:ring-ring/30 disabled:opacity-60"
        />
      ))}
    </div>
  );
}

export function ApplyWizard({
  group,
  neighborhoods,
  kvkk,
}: {
  group: WizardGroup;
  neighborhoods: string[];
  kvkk: InfoPage;
}) {
  const { locale, t } = useI18n();
  const uid = useId();
  const top = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [id, setId] = useState<Identity>(EMPTY_ID);
  const [errs, setErrs] = useState<Record<string, string>>({});

  const [phone, setPhone] = useState("");
  const [verifiedPhone, setVerifiedPhone] = useState<string | null>(null);
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [otpMsg, setOtpMsg] = useState<string | null>(null);
  const [otpBad, setOtpBad] = useState(false);
  const [hood, setHood] = useState("");
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState("");

  const [privacy, setPrivacy] = useState(false);
  const [photo, setPhoto] = useState<boolean | null>(null);
  const [smsAnn, setSmsAnn] = useState<boolean | null>(null);
  const [health, setHealth] = useState(false);
  const [edu, setEdu] = useState(false);
  const [healthNote, setHealthNote] = useState("");
  const [contact, setContact] = useState({ name: "", relation: "", phone: "" });
  const [files, setFiles] = useState<File[]>([]);
  const [kvkkOpen, setKvkkOpen] = useState(false);
  const req = group.requirements;

  const [result, setResult] = useState<ApplyResult | null>(null);
  const [suggestions, setSuggestions] = useState<Awaited<ReturnType<typeof suggestionCards>>>([]);
  const [pending, start] = useTransition();

  const iso = toIso(id.birth);
  const minor = iso ? ageOn(iso, todayIso()) < 18 : false;

  useEffect(() => {
    if (!expiresAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);
  const remaining = expiresAt ? Math.max(0, Math.round((expiresAt - now) / 1000)) : 0;

  const go = (s: 1 | 2 | 3 | 4) => {
    setStep(s);
    requestAnimationFrame(() => {
      top.current?.scrollIntoView({ block: "start" });
      top.current?.focus();
    });
  };

  const genderWord = group.gender === "K" ? t.course.gender.K : group.gender === "E" ? t.course.gender.E : "";
  const ruleMsg = (e: string) =>
    e === "gender"
      ? fmt(t.apply.errors.gender, { gender: genderWord.toLocaleLowerCase(locale === "tr" ? "tr" : undefined) })
      : e === "verify_first"
        ? t.apply.verifyFirst
        : (t.apply.errors as Record<string, string>)[e] ?? t.apply.errors.generic;

  function validateStep1() {
    const e: Record<string, string> = {};
    if (!isValidTckn(id.tckn)) e.tckn = id.tckn ? t.apply.invalidTckn : t.apply.required;
    if (id.firstName.trim().length < 2) e.firstName = t.apply.required;
    if (id.lastName.trim().length < 2) e.lastName = t.apply.required;
    if (!iso) e.birth = id.birth ? t.apply.invalidDate : t.apply.required;
    if (!id.gender) e.gender = t.apply.required;
    if (iso && minor) {
      if (id.gFirst.trim().length < 2) e.gFirst = t.apply.required;
      if (id.gLast.trim().length < 2) e.gLast = t.apply.required;
      if (!id.relation) e.relation = t.apply.required;
    }
    // Early, friendly check of the group's age and gender rule; the server enforces it again.
    if (iso && !e.birth) {
      const a = ageOn(iso, group.classesStart);
      if ((group.ageMin != null && a < group.ageMin) || (group.ageMax != null && a > group.ageMax)) e.birth = t.apply.errors.age;
    }
    if (id.gender && group.gender !== "mixed" && id.gender !== group.gender) e.gender = ruleMsg("gender");
    setErrs(e);
    return Object.keys(e).length === 0;
  }

  function sendCode() {
    const p = normalizePhone(phone);
    if (!p) {
      setErrs({ phone: t.apply.invalidPhone });
      return;
    }
    setErrs({});
    start(async () => {
      if (await phoneAlreadyVerified(p)) {
        setVerifiedPhone(p);
        return;
      }
      const r = await sendApplyOtp(p);
      if (!r.ok) {
        setOtpMsg(r.error === "rate_limited" ? t.apply.rateLimited : t.apply.invalidPhone);
        setOtpBad(true);
        return;
      }
      setCodeSentTo(p);
      setCode("");
      setDevCode(r.devCode ?? null);
      setExpiresAt(Date.now() + 180_000);
      setOtpMsg(fmt(t.apply.codeSent, { phone: formatPhone(p) }));
      setOtpBad(false);
    });
  }

  function verify(c: string) {
    if (!codeSentTo || c.length !== 6) return;
    start(async () => {
      const r = await verifyApplyOtp(codeSentTo, c);
      if (r.ok) {
        setVerifiedPhone(codeSentTo);
        setOtpMsg(t.apply.verified);
        setOtpBad(false);
        setDevCode(null);
      } else {
        setOtpMsg(r.error === "expired" ? t.apply.codeExpired : r.error === "too_many" ? t.apply.codeTooMany : t.apply.codeInvalid);
        setOtpBad(true);
        setCode("");
      }
    });
  }

  function validateStep2() {
    const e: Record<string, string> = {};
    const p = normalizePhone(phone);
    if (!p) e.phone = t.apply.invalidPhone;
    else if (verifiedPhone !== p) e.phone = t.apply.verifyFirst;
    if (!hood) e.hood = t.apply.required;
    if (!minor && req.contact.level !== "off") {
      const any = contact.name.trim() || contact.relation || contact.phone.trim();
      if (req.contact.level === "required" || any) {
        if (contact.name.trim().length < 3) e.cName = t.apply.required;
        if (!contact.relation) e.cRelation = t.apply.required;
        const cp = normalizePhone(contact.phone);
        if (!cp) e.cPhone = contact.phone ? t.apply.invalidPhone : t.apply.required;
        else if (cp === p) e.cPhone = t.apply.contactSame;
      }
    }
    setErrs(e);
    return Object.keys(e).length === 0;
  }

  function submit() {
    const e: Record<string, string> = {};
    if (!privacy) e.privacy = t.apply.errors.privacy_required;
    if (photo === null) e.photo = t.apply.required;
    if (smsAnn === null) e.smsAnn = t.apply.required;
    if (req.health.level === "required" && !health) e.health = t.apply.errors.health;
    if (req.documents.level === "required" && !files.length) e.files = t.apply.errors.documents_required;
    if (group.educationReq && !edu) e.edu = t.apply.errors.education;
    setErrs(e);
    if (Object.keys(e).length) return;
    start(async () => {
      const r = await submitApplication({
        groupId: group.id,
        tckn: id.tckn,
        firstName: id.firstName,
        lastName: id.lastName,
        birthDate: iso!,
        gender: id.gender as "K" | "E",
        guardian: minor ? { firstName: id.gFirst, lastName: id.gLast, relation: id.relation } : null,
        phone: verifiedPhone!,
        neighborhood: hood,
        address,
        email,
        privacy,
        photoVideo: !!photo,
        smsAnnouncements: !!smsAnn,
        healthDeclared: health,
        healthNote: req.health.level !== "off" ? healthNote : "",
        emergency:
          !minor && req.contact.level !== "off" && contact.name.trim()
            ? { name: contact.name.trim(), relation: contact.relation, phone: contact.phone }
            : null,
        educationConfirmed: edu,
      }, (() => {
        const fd = new FormData();
        if (req.documents.level !== "off") for (const f of files) fd.append("documents", f);
        return fd;
      })());
      setResult(r);
      if (!r.ok && r.suggestions.length) setSuggestions(await suggestionCards(r.suggestions, locale));
      else setSuggestions([]);
      if (r.ok) go(4);
    });
  }

  function anotherChild() {
    setId(EMPTY_ID);
    setResult(null);
    setSuggestions([]);
    setPrivacy(false);
    setPhoto(null);
    setSmsAnn(null);
    setHealth(false);
    setEdu(false);
    setHealthNote("");
    setContact({ name: "", relation: "", phone: "" });
    setFiles([]);
    go(1);
  }

  const err = (k: string) => (errs[k] ? { "aria-invalid": true as const, "aria-describedby": `${uid}-${k}-err` } : {});
  const fid = (k: string) => `${uid}-${k}`;
  const schedule = [formatDays(group.days, locale), formatTimeRange(group.start, group.end)].filter(Boolean).join(", ");

  // ---- Result -------------------------------------------------------------------------------
  if (step === 4 && result?.ok) {
    const msg =
      result.status === "invited"
        ? fmt(t.apply.resultInvited, {
            date: result.inviteExpiresAt ? new Date(result.inviteExpiresAt).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Istanbul" }) : "",
            center: result.center ?? "",
          })
        : result.status === "waitlist"
          ? fmt(t.apply.resultWaitlist, { n: result.queueNo ?? "" })
          : result.status === "pending"
            ? t.apply.resultPending
            : t.apply.resultEnrolled;
    return (
      <div ref={top} tabIndex={-1} className="outline-none">
        <div className="rounded-3xl border-2 border-status-open/40 bg-status-open-wash p-6 sm:p-8" role="status">
          <CheckCircle2 className="size-10 text-status-open" aria-hidden />
          <h2 className="mt-3 font-heading text-3xl font-bold tracking-tight">{t.apply.successTitle}</h2>
          <p className="mt-6 text-sm font-medium text-muted-foreground">{t.apply.successNo}</p>
          <p className="font-heading text-5xl font-extrabold tracking-tight tabular-nums sm:text-6xl">{result.number}</p>
          <p className="mt-2 text-sm text-muted-foreground">{t.apply.successSms}</p>
          <p className="mt-6 max-w-prose text-lg leading-relaxed">{msg}</p>
        </div>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Button size="lg" className="rounded-full h-12 px-5 text-base" onClick={anotherChild}>
            {t.apply.anotherChild}
          </Button>
          <Link href={`/${locale}/my-applications`} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "rounded-full h-12 px-5 text-base")}>
            {t.apply.myApps}
          </Link>
          <Link href={`/${locale}/courses`} className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "rounded-full h-12 px-5 text-base")}>
            {t.apply.browse}
          </Link>
        </div>
      </div>
    );
  }

  const steps = [t.apply.step1, t.apply.step2, t.apply.step3];

  return (
    <div ref={top} tabIndex={-1} className="scroll-mt-24 outline-none">
      <div
        className="flex gap-4 rounded-2xl p-4 ring-1 ring-border/60 sm:p-5"
        style={{ background: `color-mix(in oklab, ${group.theme.color} 9%, white)` }}
      >
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl text-white" style={{ background: group.theme.color }}>
          <CategoryIcon name={group.theme.icon} className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
        <p className="text-sm text-muted-foreground">{t.apply.group}</p>
        <div className="mt-1 flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-heading text-lg font-bold">
              {group.courseName}
              {group.label && <span className="font-sans font-normal text-muted-foreground"> ({group.label})</span>}
            </p>
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[0.95rem]">
              {group.center && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-4 text-muted-foreground" aria-hidden />
                  {group.center}
                </span>
              )}
              {schedule && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="size-4 text-muted-foreground" aria-hidden />
                  {schedule}
                </span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <StatusPill tone={group.state === "open" ? "open" : group.state === "waitlist" ? "wait" : "closed"}>
              {t.course.status[group.state]}
            </StatusPill>
            <Link href={`/${locale}/courses/${group.courseId}#gruplar`} className="text-sm font-semibold text-vine underline-offset-4 hover:underline">
              {t.apply.change}
            </Link>
          </div>
        </div>
        {group.lottery && <p className="mt-3 text-sm text-grape">{t.course.lotteryHint}</p>}
        </div>
      </div>

      <div className="mt-8">
        <p className="text-sm font-medium text-muted-foreground">{fmt(t.apply.stepOf, { n: step })}</p>
        <h2 className="mt-1 font-heading text-2xl font-bold tracking-tight">{steps[step - 1]}</h2>
        <ol className="mt-4 grid grid-cols-3 gap-2" aria-label={t.apply.title}>
          {steps.map((s, i) => (
            <li key={s} aria-current={i + 1 === step ? "step" : undefined}>
              <span className={cn("block h-1.5 rounded-full", i < step ? "bg-vine" : "bg-border")} />
              <span className="sr-only">
                {s}
                {i + 1 < step ? ` (${t.apply.stepDone})` : ""}
              </span>
            </li>
          ))}
        </ol>
      </div>

      {devCode && (
        <p className="mt-6 flex items-center gap-2 rounded-xl border border-dashed border-sun/60 bg-sun-wash px-4 py-3 text-sm text-[#6b4710]" role="note">
          <FlaskConical className="size-4 shrink-0" aria-hidden />
          {fmt(t.apply.devCode, { code: devCode })}
        </p>
      )}

      <div className="mt-6 space-y-5">
        {step === 1 && (
          <form
            noValidate
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (validateStep1()) go(2);
            }}
          >
            <Field id={fid("tckn")} label={t.apply.tckn} hint={t.apply.tcknHint} error={errs.tckn}>
              <input
                id={fid("tckn")}
                inputMode="numeric"
                autoComplete="off"
                maxLength={11}
                value={id.tckn}
                onChange={(e) => setId({ ...id, tckn: e.target.value.replace(/\D/g, "") })}
                className={cn(field, "tracking-wider tabular-nums")}
                {...err("tckn")}
              />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id={fid("firstName")} label={t.apply.firstName} error={errs.firstName}>
                <input id={fid("firstName")} autoComplete="given-name" value={id.firstName} onChange={(e) => setId({ ...id, firstName: e.target.value })} className={field} {...err("firstName")} />
              </Field>
              <Field id={fid("lastName")} label={t.apply.lastName} error={errs.lastName}>
                <input id={fid("lastName")} autoComplete="family-name" value={id.lastName} onChange={(e) => setId({ ...id, lastName: e.target.value })} className={field} {...err("lastName")} />
              </Field>
            </div>
            <Field id={fid("birth")} label={t.apply.birthDate} error={errs.birth}>
              <input
                id={fid("birth")}
                inputMode="numeric"
                autoComplete="bday"
                placeholder={t.apply.birthHint}
                value={id.birth}
                onChange={(e) => setId({ ...id, birth: maskBirth(e.target.value) })}
                className={cn(field, "tabular-nums sm:w-56")}
                {...err("birth")}
              />
            </Field>
            <fieldset className="space-y-2" {...(errs.gender ? { "aria-describedby": `${uid}-gender-err` } : {})}>
              <legend className="font-medium">{t.apply.gender}</legend>
              <div className="flex gap-2">
                {(["K", "E"] as const).map((g) => (
                  <label
                    key={g}
                    className="flex min-h-12 flex-1 cursor-pointer items-center gap-3 rounded-2xl bg-card shadow-soft ring-1 ring-border/60 px-3.5 has-[:checked]:ring-2 has-[:checked]:ring-vine has-[:checked]:bg-vine-wash has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40 sm:flex-none sm:pr-8"
                  >
                    <input type="radio" name="gender" checked={id.gender === g} onChange={() => setId({ ...id, gender: g })} className="size-5 accent-[var(--vine)]" />
                    {g === "K" ? t.apply.female : t.apply.male}
                  </label>
                ))}
              </div>
              {errs.gender && (
                <p id={`${uid}-gender-err`} className="text-sm font-medium text-destructive">
                  {errs.gender}
                </p>
              )}
            </fieldset>

            {minor ? (
              <fieldset className="space-y-4 rounded-2xl border-2 border-grape/20 bg-grape-wash/50 p-4 sm:p-5">
                <legend className="px-1 font-heading text-lg font-bold">{t.apply.guardianTitle}</legend>
                <p className="text-[0.95rem]">{t.apply.minorBox}</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id={fid("gFirst")} label={t.apply.guardianFirstName} error={errs.gFirst}>
                    <input id={fid("gFirst")} value={id.gFirst} onChange={(e) => setId({ ...id, gFirst: e.target.value })} className={field} {...err("gFirst")} />
                  </Field>
                  <Field id={fid("gLast")} label={t.apply.guardianLastName} error={errs.gLast}>
                    <input id={fid("gLast")} value={id.gLast} onChange={(e) => setId({ ...id, gLast: e.target.value })} className={field} {...err("gLast")} />
                  </Field>
                </div>
                <Field id={fid("relation")} label={t.apply.relation} error={errs.relation}>
                  <select id={fid("relation")} value={id.relation} onChange={(e) => setId({ ...id, relation: e.target.value })} className={cn(field, "sm:w-56")} {...err("relation")}>
                    <option value="" disabled>
                      {t.apply.relation}
                    </option>
                    {t.apply.relations.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </Field>
              </fieldset>
            ) : (
              <p className="rounded-xl bg-muted px-4 py-3 text-[0.95rem] text-muted-foreground">{t.apply.minorBox}</p>
            )}
            <p className="text-sm text-muted-foreground">{t.apply.identityNote}</p>
            <Button type="submit" size="lg" className="rounded-full h-12 w-full text-base sm:w-auto sm:px-10">
              {t.apply.next}
            </Button>
          </form>
        )}

        {step === 2 && (
          <form
            noValidate
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (validateStep2()) go(3);
            }}
          >
            <Field id={fid("phone")} label={minor ? t.apply.guardianPhone : t.apply.phone} error={errs.phone}>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id={fid("phone")}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder={t.apply.phonePlaceholder}
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (verifiedPhone && normalizePhone(e.target.value) !== verifiedPhone) setVerifiedPhone(null);
                  }}
                  disabled={!!verifiedPhone && normalizePhone(phone) === verifiedPhone}
                  className={cn(field, "tabular-nums sm:flex-1")}
                  {...err("phone")}
                />
                {verifiedPhone && normalizePhone(phone) === verifiedPhone ? (
                  <span className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-status-open-wash px-4 font-semibold text-status-open">
                    <Check className="size-5" aria-hidden /> {t.apply.verified}
                  </span>
                ) : (
                  <Button type="button" variant="outline" size="lg" className="rounded-full h-12 px-5 text-base" onClick={sendCode} disabled={pending || (!!codeSentTo && remaining > 150)}>
                    {pending && !codeSentTo ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                    {codeSentTo ? t.apply.resendCode : t.apply.sendCode}
                  </Button>
                )}
              </div>
            </Field>

            {codeSentTo && verifiedPhone !== normalizePhone(phone) && (
              <div className="space-y-2">
                <p className="font-medium">{t.apply.code}</p>
                <OtpBoxes
                  label={t.apply.code}
                  value={code}
                  disabled={pending}
                  onChange={(v) => {
                    setCode(v);
                    if (v.length === 6) verify(v);
                  }}
                />
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Clock className="size-4" aria-hidden />
                  {t.apply.codeValid}
                  {remaining > 0 && (
                    <span className="tabular-nums">
                      ({Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")})
                    </span>
                  )}
                </p>
              </div>
            )}
            <p aria-live="polite" className={cn("min-h-5 text-sm font-medium", otpBad ? "text-destructive" : "text-muted-foreground")}>
              {otpMsg}
            </p>

            <Field id={fid("hood")} label={t.apply.neighborhood} error={errs.hood}>
              <select id={fid("hood")} value={hood} onChange={(e) => setHood(e.target.value)} className={field} {...err("hood")}>
                <option value="" disabled>
                  {t.apply.chooseNeighborhood}
                </option>
                {neighborhoods.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </Field>
            <Field id={fid("address")} label={t.apply.address} optional={t.apply.optional}>
              <input id={fid("address")} autoComplete="street-address" value={address} onChange={(e) => setAddress(e.target.value)} className={field} />
            </Field>
            <Field id={fid("email")} label={t.apply.email} optional={t.apply.optional}>
              <input id={fid("email")} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
            </Field>
            {!minor && req.contact.level !== "off" && (
              <fieldset className="space-y-4 rounded-2xl border-2 border-grape/20 bg-grape-wash/50 p-4 sm:p-5">
                <legend className="px-1 font-heading text-lg font-bold">
                  {t.apply.contactTitle}
                  {req.contact.level === "optional" && <span className="ml-1 font-sans text-sm font-normal text-muted-foreground">({t.apply.optional})</span>}
                </legend>
                <p className="text-[0.95rem]">{t.apply.contactLead}</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id={fid("cName")} label={t.apply.contactName} error={errs.cName}>
                    <input id={fid("cName")} autoComplete="off" value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} className={field} {...err("cName")} />
                  </Field>
                  <Field id={fid("cRelation")} label={t.apply.relation} error={errs.cRelation}>
                    <select id={fid("cRelation")} value={contact.relation} onChange={(e) => setContact({ ...contact, relation: e.target.value })} className={field} {...err("cRelation")}>
                      <option value="" disabled>
                        {t.apply.relation}
                      </option>
                      {t.apply.contactRelations.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <Field id={fid("cPhone")} label={t.apply.contactPhone} error={errs.cPhone}>
                  <input
                    id={fid("cPhone")}
                    type="tel"
                    inputMode="tel"
                    autoComplete="off"
                    placeholder={t.apply.phonePlaceholder}
                    value={contact.phone}
                    onChange={(e) => setContact({ ...contact, phone: e.target.value })}
                    className={cn(field, "tabular-nums sm:w-72")}
                    {...err("cPhone")}
                  />
                </Field>
              </fieldset>
            )}
            <div className="flex flex-col-reverse gap-3 sm:flex-row">
              <Button type="button" variant="ghost" size="lg" className="rounded-full h-12 text-base" onClick={() => go(1)}>
                {t.apply.back}
              </Button>
              <Button type="submit" size="lg" className="rounded-full h-12 text-base sm:px-10">
                {t.apply.next}
              </Button>
            </div>
          </form>
        )}

        {step === 3 && (
          <form
            noValidate
            className="space-y-6"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <div className="space-y-1.5">
              <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-3.5 has-[:checked]:ring-2 has-[:checked]:ring-vine has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40">
                <input type="checkbox" checked={privacy} onChange={(e) => setPrivacy(e.target.checked)} className="mt-0.5 size-5 accent-[var(--vine)]" />
                <span>
                  {t.apply.privacy}.{" "}
                  <button type="button" onClick={() => setKvkkOpen(true)} className="font-semibold text-vine underline underline-offset-4">
                    {t.apply.privacyLink}
                  </button>
                </span>
              </label>
              {errs.privacy && <p className="text-sm font-medium text-destructive">{errs.privacy}</p>}
            </div>
            <ChoiceRow name="photo" legend={t.apply.photo} hint={t.apply.photoHint} value={photo} onChange={setPhoto} error={errs.photo} />
            <ChoiceRow name="sms" legend={t.apply.smsAnn} hint={t.apply.smsAnnHint} value={smsAnn} onChange={setSmsAnn} error={errs.smsAnn} />
            {req.health.level !== "off" && (
              <section aria-labelledby={fid("healthH")} className="space-y-4 rounded-2xl bg-card p-4 shadow-soft ring-1 ring-border/60 sm:p-5">
                <h3 id={fid("healthH")} className="font-heading text-lg font-bold">
                  {t.apply.healthTitle}
                  {req.health.level === "optional" && <span className="ml-1 font-sans text-sm font-normal text-muted-foreground">({t.apply.optional})</span>}
                </h3>
                {/* Long declarations scroll inside the card; tabIndex lets keyboard users scroll it too. */}
                <div
                  role="region"
                  aria-labelledby={fid("healthH")}
                  tabIndex={0}
                  className="max-h-72 overflow-y-auto whitespace-pre-line rounded-xl bg-muted/60 p-4 text-[0.95rem] leading-relaxed outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
                >
                  {req.health.text ?? t.apply.health}
                </div>
                <div className="space-y-1.5">
                  <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-2xl bg-card p-3.5 ring-1 ring-border/60 has-[:checked]:bg-vine-wash has-[:checked]:ring-2 has-[:checked]:ring-vine has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40">
                    <input
                      type="checkbox"
                      checked={health}
                      onChange={(e) => {
                        setHealth(e.target.checked);
                        if (e.target.checked)
                          setErrs((prev) => {
                            const rest = { ...prev };
                            delete rest.health;
                            return rest;
                          });
                      }}
                      className="mt-0.5 size-5 accent-[var(--vine)]"
                      {...(errs.health ? { "aria-invalid": true as const, "aria-describedby": `${uid}-health-err` } : {})}
                    />
                    <span className="font-semibold">{t.apply.healthAccept}</span>
                  </label>
                  {errs.health && (
                    <p id={`${uid}-health-err`} className="flex items-center gap-1.5 text-sm font-medium text-destructive">
                      <AlertCircle className="size-4 shrink-0" aria-hidden />
                      {errs.health}
                    </p>
                  )}
                </div>
                <Field id={fid("healthNote")} label={t.apply.healthNoteLabel} hint={t.apply.healthNoteHint} optional={t.apply.optional}>
                  <textarea
                    id={fid("healthNote")}
                    rows={3}
                    maxLength={500}
                    value={healthNote}
                    onChange={(e) => setHealthNote(e.target.value)}
                    aria-describedby={`${uid}-healthNote-hint`}
                    className={cn(field, "h-auto py-3 leading-relaxed")}
                  />
                </Field>
              </section>
            )}
            {req.documents.level !== "off" && (
              <section aria-labelledby={fid("docsH")} className="space-y-3 rounded-2xl bg-card p-4 shadow-soft ring-1 ring-border/60 sm:p-5">
                <h3 id={fid("docsH")} className="font-heading text-lg font-bold">
                  {t.apply.documentsTitle}
                  {req.documents.level === "optional" && <span className="ml-1 font-sans text-sm font-normal text-muted-foreground">({t.apply.optional})</span>}
                </h3>
                {req.documents.text && <p className="whitespace-pre-line">{req.documents.text}</p>}
                <p className="text-sm text-muted-foreground">{t.apply.documentsLead}</p>
                {files.length > 0 && (
                  <ul className="divide-y rounded-xl ring-1 ring-border/60" aria-label={t.apply.documentsTitle}>
                    {files.map((f, i) => (
                      <li key={`${f.name}-${i}`} className="flex items-center gap-3 px-3.5 py-2.5">
                        <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{f.name}</span>
                          <span className="block text-sm text-muted-foreground tabular-nums">{sizeText(f.size)}</span>
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-10 rounded-full"
                          aria-label={`${t.apply.documentsRemove}: ${f.name}`}
                          onClick={() => setFiles(files.filter((_, j) => j !== i))}
                        >
                          <X className="size-4" aria-hidden />
                          <span className="hidden sm:inline">{t.apply.documentsRemove}</span>
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
                {files.length < MAX_FILES && (
                  <label className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-full border border-input bg-card px-5 font-semibold transition-colors hover:bg-muted has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40">
                    <Paperclip className="size-4" aria-hidden />
                    {t.apply.documentsAdd}
                    <input
                      type="file"
                      multiple
                      accept={FILE_ACCEPT}
                      className="sr-only"
                      {...(errs.files ? { "aria-invalid": true as const, "aria-describedby": `${uid}-files-err` } : {})}
                      onChange={async (e) => {
                        const picked = [...(e.target.files ?? [])];
                        e.target.value = "";
                        const r = await acceptFiles(files, picked);
                        const problem = r.problem
                          ? { bad_type: t.apply.documentsBadType, too_big: t.apply.documentsTooBig, too_many: t.apply.documentsTooMany }[r.problem]
                          : "";
                        setFiles(r.files);
                        setErrs((prev) => {
                          const rest = { ...prev };
                          delete rest.files;
                          return problem ? { ...rest, files: problem } : rest;
                        });
                      }}
                    />
                  </label>
                )}
                <div aria-live="polite">
                  {errs.files && (
                    <p id={`${uid}-files-err`} className="flex items-center gap-1.5 text-sm font-medium text-destructive">
                      <AlertCircle className="size-4 shrink-0" aria-hidden />
                      {errs.files}
                    </p>
                  )}
                </div>
              </section>
            )}
            {group.educationReq && (
              <div className="space-y-1.5">
                <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-3.5 has-[:checked]:ring-2 has-[:checked]:ring-vine">
                  <input type="checkbox" checked={edu} onChange={(e) => setEdu(e.target.checked)} className="mt-0.5 size-5 accent-[var(--vine)]" />
                  {fmt(t.apply.education, { req: group.educationReq })}
                </label>
                {errs.edu && <p className="text-sm font-medium text-destructive">{errs.edu}</p>}
              </div>
            )}

            <div aria-live="assertive">
              {result && !result.ok && (
                <div className="rounded-2xl border-2 border-destructive/30 bg-red-50 p-4 sm:p-5">
                  <ul className="space-y-1.5">
                    {result.errors.map((e) => (
                      <li key={e} className="flex gap-2 font-medium text-destructive">
                        <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                        {e === "invalid" ? t.apply.errors.generic : ruleMsg(e)}
                      </li>
                    ))}
                  </ul>
                  {result.errors.includes("verify_first") && (
                    <Button type="button" variant="outline" className="rounded-full mt-3" onClick={() => go(2)}>
                      {t.apply.step2}
                    </Button>
                  )}
                  {suggestions.length > 0 && (
                    <div className="mt-5">
                      <p className="font-heading font-bold text-foreground">{t.apply.suggestions}</p>
                      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                        {suggestions.map((s) => (
                          <li key={s.id}>
                            <Link
                              href={`/${locale}/apply/${s.id}`}
                              className="block h-full rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-3.5 text-foreground transition-colors hover:ring-vine"
                            >
                              <span className="font-semibold">
                                {s.courseName}
                                {s.label && <span className="font-normal text-muted-foreground"> ({s.label})</span>}
                              </span>
                              <span className="mt-1 block text-sm text-muted-foreground">
                                {[s.center, formatDays(s.days, locale), formatTimeRange(s.start, s.end)].filter(Boolean).join(", ")}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-col-reverse gap-3 sm:flex-row">
              <Button type="button" variant="ghost" size="lg" className="rounded-full h-12 text-base" onClick={() => go(2)} disabled={pending}>
                {t.apply.back}
              </Button>
              <Button type="submit" size="lg" className="rounded-full h-12 gap-2 text-base sm:px-10" disabled={pending}>
                {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
                {pending ? t.apply.sending : t.apply.submit}
              </Button>
            </div>
          </form>
        )}
      </div>

      <Dialog open={kvkkOpen} onOpenChange={setKvkkOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-heading text-xl">{kvkk.title}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 text-[0.95rem] leading-relaxed">
            {kvkk.sections.map((s, i) => (
              <section key={i}>
                {s.heading && <h3 className="font-semibold">{s.heading}</h3>}
                {s.body.map((p, j) => (
                  <p key={j} className="mt-1.5">
                    {p}
                  </p>
                ))}
              </section>
            ))}
          </div>
          <Button
            size="lg"
            className="rounded-full h-11"
            onClick={() => {
              setPrivacy(true);
              setKvkkOpen(false);
            }}
          >
            {t.apply.privacy}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
