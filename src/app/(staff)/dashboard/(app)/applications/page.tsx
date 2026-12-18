import { requireStaff } from "@/server/auth";
import { pickTerm, scopedGroups, scheduleText } from "@/server/panel/scope";
import { queryApplications } from "@/server/panel/applications";
import { deskOptions } from "@/server/panel/desk";
import { CANCEL_REASONS } from "@/server/enrollment";
import { OPS_ROLES } from "@/components/panel/nav";
import { maskTckn } from "@/domain/tckn";
import { formatPhone } from "@/domain/phone";
import { ApplicationsView } from "./view";

export const metadata = { title: "Başvurular" };

type SP = { term?: string; group?: string; status?: string; channel?: string; from?: string; to?: string; q?: string };

export default async function ApplicationsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff(OPS_ROLES);
  const sp = await searchParams;
  const { terms, term } = await pickTerm(sp.term);
  const groups = term ? await scopedGroups(user, term.id) : [];
  const activity = (g: (typeof groups)[number]) => g.counts.seats + g.counts.waitlist + g.counts.pending;
  // Without an explicit choice, open the busiest group: that is the one the desk is working on.
  const configured = groups.filter((g) => g.g.capacity || activity(g) > 0).sort((a, b) => activity(b) - activity(a));
  const all = sp.group === "tumu";
  const selected = all ? null : (groups.find((g) => g.g.id === Number(sp.group)) ?? configured[0] ?? null);
  const groupIds = all ? groups.map((g) => g.g.id) : selected ? [selected.g.id] : [];
  const rows = await queryApplications({ groupIds, status: sp.status, channel: sp.channel, from: sp.from, to: sp.to, q: sp.q });
  const labelById = new Map(groups.map((g) => [g.g.id, g.label]));
  const desk = await deskOptions(user);

  return (
    <ApplicationsView
      terms={terms.map((t) => ({ id: t.id, name: t.name }))}
      termId={term?.id}
      groups={groups.map((g) => ({
        id: g.g.id,
        label: g.label,
        schedule: scheduleText(g.g),
        state: g.state,
        seats: g.counts.seats,
        capacity: g.g.capacity ?? 0,
        waitlist: g.counts.waitlist,
        pending: g.counts.pending,
        lottery: g.g.placementMethod === "lottery",
        lotteryDrawnAt: g.g.lotteryDrawnAt?.toISOString() ?? null,
        closesAt: g.t.applyClosesAt.toISOString(),
      }))}
      selectedId={selected?.g.id ?? null}
      showAll={all}
      filters={{ status: sp.status ?? "", channel: sp.channel ?? "", from: sp.from ?? "", to: sp.to ?? "", q: sp.q ?? "" }}
      rows={rows.map(({ a, p }) => ({
        id: a.id,
        personId: p.id,
        number: a.number,
        name: `${p.firstName} ${p.lastName}`,
        tc: p.tckn ? maskTckn(p.tckn) : p.foreignIdNo ? "Yabancı" : "-",
        phone: formatPhone(a.contactPhone),
        phoneVerified: a.phoneVerified,
        channel: a.channel,
        status: a.status,
        queueNo: a.queueNo,
        createdAt: a.createdAt.toISOString(),
        inviteExpiresAt: a.inviteExpiresAt?.toISOString() ?? null,
        cancelReason: a.cancelReason,
        group: labelById.get(a.groupId) ?? "",
      }))}
      cancelReasons={[...CANCEL_REASONS]}
      desk={desk}
    />
  );
}
