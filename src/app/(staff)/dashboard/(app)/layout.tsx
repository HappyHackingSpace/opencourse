import { redirect } from "next/navigation";
import { getStaff, staffLogout } from "@/server/auth";
import { navFor, ROLE_LABEL } from "@/components/panel/nav";
import { PanelSidebar } from "@/components/panel/sidebar";
import { expireInvites } from "@/server/enrollment";
import { getSettings, logoSrc, shortName } from "@/lib/site";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await getStaff();
  if (!user) redirect("/login");
  // Cheap safety net besides the background ticker: lapsed invites are processed on panel use.
  await expireInvites().catch(() => 0);

  async function logout() {
    "use server";
    await staffLogout();
    redirect("/login");
  }

  const settings = await getSettings();
  return (
    <div className="min-h-screen">
      <PanelSidebar
        items={navFor(user.role)}
        user={{ fullName: user.fullName, roleLabel: ROLE_LABEL[user.role], directorate: user.directorate?.shortTr ?? null }}
        brand={{ name: shortName(settings), logo: logoSrc(settings) }}
        logout={logout}
      />
      <div className="lg:pl-64">
        <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</div>
      </div>
    </div>
  );
}
