"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { ExternalLink, Menu, X } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { LangSwitch } from "./lang-switch";
import { A11yMenu } from "./a11y-menu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function SiteHeader({ mainSiteUrl, logo }: { mainSiteUrl: string; logo: string }) {
  const { locale, t } = useI18n();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const links = [
    { href: `/${locale}/courses`, label: t.nav.courses },
    { href: `/${locale}/centers`, label: t.nav.centers },
    { href: `/${locale}/directorates`, label: t.nav.directorates },
    { href: `/${locale}/announcements`, label: t.nav.announcements },
    { href: `/${locale}/my-applications`, label: t.nav.myApplications },
  ];
  const isActive = (href: string) => path === href || path.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 no-print sm:px-4">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 rounded-2xl border border-border/70 bg-background/80 px-3 shadow-soft backdrop-blur-xl supports-[backdrop-filter]:bg-background/70 sm:px-4">
        <Link href={`/${locale}`} className="flex shrink-0 items-center gap-2.5 rounded-xl" onClick={() => setOpen(false)}>
          <Image src={logo} alt="" width={40} height={40} priority unoptimized className="size-10 rounded-lg object-contain" />
          <span className="flex flex-col leading-tight">
            <span className="font-heading text-[0.95rem] font-bold tracking-tight">{t.brand.org}</span>
            <span className="text-xs text-muted-foreground">{t.brand.site}</span>
          </span>
        </Link>

        <nav aria-label={t.nav.menu} className="ml-4 hidden items-center gap-0.5 lg:flex">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={isActive(l.href) ? "page" : undefined}
              className="rounded-full px-3.5 py-2 text-[0.95rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-[current=page]:bg-basalt aria-[current=page]:text-white"
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {mainSiteUrl && (
            <a
              href={mainSiteUrl}
              className="hidden items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground xl:inline-flex"
            >
              {t.nav.mainSite} <ExternalLink className="size-3" aria-hidden />
            </a>
          )}
          <Suspense>
            <LangSwitch className="hidden sm:flex" />
          </Suspense>
          <A11yMenu />
          <Button
            variant="outline"
            size="icon-lg"
            className="size-10 rounded-full lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? t.nav.close : t.nav.menu}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X /> : <Menu />}
          </Button>
        </div>
      </div>

      <div id="mobile-nav" hidden={!open} className="mx-auto mt-2 max-w-6xl rounded-2xl border bg-background shadow-soft lg:hidden">
        <nav className="flex flex-col p-3" aria-label={t.nav.menu}>
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              aria-current={isActive(l.href) ? "page" : undefined}
              className={cn(
                "rounded-xl px-3 py-3 text-lg font-medium",
                isActive(l.href) ? "bg-basalt text-white" : "hover:bg-muted",
              )}
            >
              {l.label}
            </Link>
          ))}
          <div className="mt-3 flex items-center justify-between border-t pt-4">
            <Suspense>
              <LangSwitch />
            </Suspense>
            {mainSiteUrl && (
              <a href={mainSiteUrl} className="inline-flex items-center gap-1 text-sm text-muted-foreground">
                {t.nav.mainSite} <ExternalLink className="size-3" aria-hidden />
              </a>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
