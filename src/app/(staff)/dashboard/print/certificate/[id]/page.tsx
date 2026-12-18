import { notFound } from "next/navigation";
import { requireStaff } from "@/server/auth";
import { scopedGroup } from "@/server/panel/admin-scope";
import { printableCerts } from "@/server/panel/certificates";
import { Certificate } from "@/components/panel/admin/certificate";
import { PrintShell } from "@/components/panel/admin/print-shell";
import { getSettings, logoSrc, orgNameIn } from "@/lib/site";

export const metadata = { title: "Belge yazdır" };

export default async function PrintOne({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaff(["admin", "manager", "staff"]);
  const [c] = await printableCerts({ ids: [Number((await params).id)] });
  if (!c || !(await scopedGroup(user, c.groupId))) notFound();
  const settings = await getSettings();
  const org = { name: orgNameIn(settings, "tr"), logo: logoSrc(settings) };
  return (
    <PrintShell back={`/dashboard/certificates?g=${c.groupId}`} title={`${c.fullName} · ${c.number}`}>
      <Certificate c={c} org={org} />
    </PrintShell>
  );
}
