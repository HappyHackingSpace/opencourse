import { notFound } from "next/navigation";
import { requireStaff } from "@/server/auth";
import { groupTitle, scopedGroup } from "@/server/panel/admin-scope";
import { printableCerts } from "@/server/panel/certificates";
import { Certificate } from "@/components/panel/admin/certificate";
import { PrintShell } from "@/components/panel/admin/print-shell";
import { getSettings, logoSrc, orgNameIn } from "@/lib/site";

export const metadata = { title: "Belgeleri yazdır" };

export default async function PrintGroup({ params }: { params: Promise<{ groupId: string }> }) {
  const user = await requireStaff(["admin", "manager", "staff"]);
  const g = await scopedGroup(user, Number((await params).groupId));
  if (!g) notFound();
  const certs = await printableCerts({ groupId: g.id });
  const settings = await getSettings();
  const org = { name: orgNameIn(settings, "tr"), logo: logoSrc(settings) };
  return (
    <PrintShell back={`/dashboard/certificates?g=${g.id}`} title={`${groupTitle(g)} · ${certs.length} belge`}>
      {certs.map((c) => (
        <Certificate key={c.id} c={c} org={org} />
      ))}
    </PrintShell>
  );
}
