import { requireStaff } from "@/server/auth";
import { deskOptions } from "@/server/panel/desk";
import { OPS_ROLES } from "@/components/panel/nav";
import { PageHeader } from "@/components/panel/page-header";
import { DeskForm } from "@/components/panel/ops/desk-form";

export const metadata = { title: "Masadan kayıt" };

export default async function DeskPage({ searchParams }: { searchParams: Promise<{ group?: string }> }) {
  const user = await requireStaff(OPS_ROLES);
  const sp = await searchParams;
  const { groups, neighborhoods } = await deskOptions(user);
  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Masadan kayıt"
        description="Masaya gelen ya da telefonla arayan vatandaşı online başvuruyla aynı kurallarla kaydedin."
      />
      <div className="rounded-2xl bg-card shadow-soft ring-1 ring-border/60 p-5 sm:p-6">
        <DeskForm groups={groups} neighborhoods={neighborhoods} defaultGroupId={Number(sp.group) || undefined} />
      </div>
    </div>
  );
}
