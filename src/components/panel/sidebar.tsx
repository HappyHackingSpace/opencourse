"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Award, BarChart3, BookOpen, ClipboardCheck, Inbox, KeyRound, LayoutDashboard, LogOut, Megaphone, Menu,
  MessageSquare, Settings, UserPlus, Users, X,
} from "lucide-react";
import type { NavItem } from "./nav";
import { cn } from "@/lib/utils";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  "layout-dashboard": LayoutDashboard, "book-open": BookOpen, inbox: Inbox, "user-plus": UserPlus, users: Users,
  "clipboard-check": ClipboardCheck, "message-square": MessageSquare, "bar-chart-3": BarChart3, award: Award,
  megaphone: Megaphone, settings: Settings,
};

type Props = {
  items: NavItem[];
  user: { fullName: string; roleLabel: string; directorate: string | null };
  brand: { name: string; logo: string };
  logout: () => Promise<void>;
};

export function PanelSidebar({ items, user, brand, logout }: Props) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => (href === "/dashboard" ? path === "/dashboard" : path === href || path.startsWith(`${href}/`));

  const body = (
    <div className="flex h-full flex-col">
      <Link href="/dashboard" className="flex items-center gap-2.5 px-5 pt-5 pb-4" onClick={() => setOpen(false)}>
        <Image src={brand.logo} alt="" width={36} height={36} unoptimized className="size-9 rounded-lg object-contain ring-1 ring-border/60" />
        <span className="leading-tight">
          <span className="block font-heading text-sm font-bold">{brand.name} Kurs</span>
          <span className="block text-xs text-muted-foreground">Müdürlük paneli</span>
        </span>
      </Link>
      <div className="mx-4 mb-4 rounded-2xl bg-card px-3.5 py-3 shadow-soft ring-1 ring-border/60">
        <p className="truncate text-sm font-semibold">{user.directorate ?? "Tüm müdürlükler"}</p>
        <p className="truncate text-xs text-muted-foreground">
          {user.fullName} · {user.roleLabel}
        </p>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3" aria-label="Panel menüsü">
        {items.map((it) => {
          const Icon = ICONS[it.icon] ?? LayoutDashboard;
          return (
            <Link
              key={it.href}
              href={it.href}
              onClick={() => setOpen(false)}
              aria-current={active(it.href) ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[0.92rem] font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground",
                "aria-[current=page]:bg-basalt aria-[current=page]:text-white aria-[current=page]:shadow-soft aria-[current=page]:hover:bg-basalt aria-[current=page]:hover:text-white",
              )}
            >
              <Icon className="size-4 shrink-0" />
              {it.label}
            </Link>
          );
        })}
      </nav>
      <div className="space-y-0.5 border-t p-3">
        <Link
          href="/dashboard/account"
          onClick={() => setOpen(false)}
          aria-current={active("/dashboard/account") ? "page" : undefined}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-sidebar-accent hover:text-foreground aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-medium aria-[current=page]:text-foreground"
        >
          <KeyRound className="size-4" /> Hesabım ve parola
        </Link>
        <form action={logout}>
          <button className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-sidebar-accent hover:text-foreground">
            <LogOut className="size-4" /> Çıkış yap
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r bg-sidebar lg:block no-print">{body}</aside>
      <div className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background px-4 lg:hidden no-print">
        <button
          aria-label={open ? "Menüyü kapat" : "Menüyü aç"}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="rounded-lg border p-2"
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
        <span className="font-heading text-sm font-bold">{brand.name} Kurs Paneli</span>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/30" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-sidebar shadow-xl">{body}</aside>
        </div>
      )}
    </>
  );
}
