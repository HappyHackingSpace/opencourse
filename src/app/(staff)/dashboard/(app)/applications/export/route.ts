import { audit, getStaff } from "@/server/auth";
import { pickTerm, scopedGroups } from "@/server/panel/scope";
import { queryApplications } from "@/server/panel/applications";
import { STATUS_LABEL_TR } from "@/server/enrollment";
import { OPS_ROLES } from "@/components/panel/nav";
import { xlsxResponse, xlsxSheet } from "@/server/panel/xlsx";

export async function GET(req: Request) {
  const user = await getStaff();
  if (!user || !OPS_ROLES.includes(user.role)) return new Response("Yetkisiz", { status: 403 });
  const sp = new URL(req.url).searchParams;
  const { term } = await pickTerm(sp.get("term") ?? undefined);
  const groups = term ? await scopedGroups(user, term.id) : [];
  const g = sp.get("group");
  const ids = g && g !== "tumu" ? groups.filter((x) => x.g.id === Number(g)).map((x) => x.g.id) : groups.map((x) => x.g.id);
  const rows = await queryApplications({
    groupIds: ids,
    status: sp.get("status") ?? undefined,
    channel: sp.get("channel") ?? undefined,
    from: sp.get("from") ?? undefined,
    to: sp.get("to") ?? undefined,
    q: sp.get("q") ?? undefined,
  });
  const label = new Map(groups.map((x) => [x.g.id, x.label]));

  const fmt = (d: Date | null) => (d ? d.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" }) : "");
  const sheet = xlsxSheet(
    "Başvurular",
    [
      { header: "Başvuru no", width: 12 },
      { header: "Grup", width: 40 },
      { header: "Ad", width: 16 },
      { header: "Soyad", width: 16 },
      { header: "TC kimlik no", width: 14 },
      { header: "Doğum tarihi", width: 12 },
      { header: "Cinsiyet", width: 9 },
      { header: "Telefon", width: 14 },
      { header: "Telefon doğrulandı", width: 10 },
      { header: "Mahalle", width: 16 },
      { header: "Kanal", width: 8 },
      { header: "Durum", width: 14 },
      { header: "Yedek sıra", width: 8 },
      { header: "Başvuru tarihi", width: 18 },
      { header: "Davet son tarihi", width: 18 },
      { header: "İptal gerekçesi", width: 22 },
    ],
    rows.map(({ a, p }) => [
      a.number,
      label.get(a.groupId) ?? "",
      p.firstName,
      p.lastName,
      p.tckn ?? p.foreignIdNo ?? "",
      p.birthDate,
      p.gender === "K" ? "Kadın" : p.gender === "E" ? "Erkek" : "",
      a.contactPhone,
      a.phoneVerified ? "Evet" : "Hayır",
      p.neighborhood ?? "",
      a.channel === "desk" ? "Masa" : "Online",
      STATUS_LABEL_TR[a.status],
      a.queueNo,
      fmt(a.createdAt),
      a.status === "invited" ? fmt(a.inviteExpiresAt) : "",
      a.cancelReason ?? "",
    ]),
  );
  await audit(user.id, "applications_export", "application", null, undefined, { rows: rows.length, groups: ids.length });
  return xlsxResponse([sheet], `basvurular-${new Date().toISOString().slice(0, 10)}.xlsx`);
}
