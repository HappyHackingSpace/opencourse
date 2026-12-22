import type { Role } from "@/db/schema";

export type NavItem = { href: string; label: string; icon: string; roles: Role[] };

const ALL: Role[] = ["admin", "manager", "staff", "instructor", "executive"];
const OPS: Role[] = ["admin", "manager", "staff"];

/** Panel navigation. Pages enforce the same roles on the server with requireStaff(). */
export const PANEL_NAV: NavItem[] = [
  { href: "/dashboard", label: "Gösterge", icon: "layout-dashboard", roles: ["admin", "manager", "staff", "executive"] },
  { href: "/dashboard/courses", label: "Kurslar ve gruplar", icon: "book-open", roles: OPS },
  { href: "/dashboard/applications", label: "Başvurular", icon: "inbox", roles: OPS },
  { href: "/dashboard/desk", label: "Masadan kayıt", icon: "user-plus", roles: OPS },
  { href: "/dashboard/trainees", label: "Kursiyerler", icon: "users", roles: OPS },
  { href: "/dashboard/attendance", label: "Yoklama", icon: "clipboard-check", roles: ["admin", "manager", "staff", "instructor"] },
  { href: "/dashboard/sms", label: "SMS gönderimi", icon: "message-square", roles: OPS },
  { href: "/dashboard/reports", label: "Raporlar", icon: "bar-chart-3", roles: ["admin", "manager", "staff", "executive"] },
  { href: "/dashboard/certificates", label: "Belgeler", icon: "award", roles: OPS },
  { href: "/dashboard/announcements", label: "Duyurular", icon: "megaphone", roles: OPS },
  { href: "/dashboard/settings", label: "Ayarlar", icon: "settings", roles: ["admin", "manager"] },
];

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Sistem yöneticisi",
  manager: "Müdürlük yöneticisi",
  staff: "Kayıt personeli",
  instructor: "Eğitmen",
  executive: "Üst yönetim",
};

export const navFor = (role: Role) => PANEL_NAV.filter((n) => n.roles.includes(role));
export { ALL as ALL_ROLES, OPS as OPS_ROLES };
