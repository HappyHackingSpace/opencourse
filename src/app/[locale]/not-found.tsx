"use client";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { useI18n } from "@/i18n/client";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  const { locale, t } = useI18n();
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <p className="font-heading text-7xl font-extrabold text-vine">404</p>
      <h1 className="mt-4 font-heading text-2xl font-bold">{t.common.notFoundTitle}</h1>
      <p className="mt-2 text-muted-foreground">{t.common.notFoundText}</p>
      <div className="mt-6 flex justify-center gap-3">
        <Link href={`/${locale}`} className={cn(buttonVariants({ size: "lg", variant: "outline" }), "rounded-full")}>{t.common.home}</Link>
        <Link href={`/${locale}/courses`} className={cn(buttonVariants({ size: "lg" }), "rounded-full")}>{t.nav.courses}</Link>
      </div>
    </div>
  );
}
