import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getDictionary, getInfo, resolveLocale } from "@/i18n";
import { isLocale } from "@/i18n/config";
import { getGroupForApply } from "@/server/catalog";
import { getSettings } from "@/lib/site";
import { ApplyWizard } from "@/components/site/apply-wizard";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: (await getDictionary(isLocale(locale) ? locale : "tr")).apply.title, robots: { index: false } };
}

export default async function ApplyPage({ params }: { params: Promise<{ locale: string; groupId: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const { groupId } = await params;
  const data = await getGroupForApply(Number(groupId), locale);
  if (!data) notFound();
  const { group, course, center } = data;
  const settings = await getSettings();
  const canApply = group.state === "open" || group.state === "waitlist";

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:py-10">
      <Link href={`/${locale}/courses/${course.id}`} className="inline-flex min-h-11 items-center gap-2 text-[0.95rem] font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> {course.name}
      </Link>
      <h1 className="mt-2 mb-6 font-heading text-3xl font-bold tracking-tight sm:text-4xl">{t.apply.title}</h1>
      {canApply ? (
        <ApplyWizard
          neighborhoods={settings.neighborhoods}
          kvkk={await getInfo(locale, "privacy")}
          group={{
            id: group.id,
            courseId: course.id,
            courseName: course.name,
            theme: data.theme,
            label: group.label,
            center: center?.name ?? null,
            days: group.days,
            start: group.start,
            end: group.end,
            ageMin: group.ageMin,
            ageMax: group.ageMax,
            gender: group.gender,
            classesStart: group.classesStart,
            state: group.state,
            lottery: group.lottery,
            requirements: data.requirements,
            educationReq: course.educationReq,
          }}
        />
      ) : (
        <div className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-6">
          <p className="font-semibold">{group.state === "soon" ? t.course.soonNote : t.apply.errors.window}</p>
          <Link href={`/${locale}/courses`} className="mt-4 inline-block font-semibold text-vine underline-offset-4 hover:underline">
            {t.apply.browse}
          </Link>
        </div>
      )}
    </div>
  );
}
