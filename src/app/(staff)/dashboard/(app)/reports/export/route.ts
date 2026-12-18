import { requireStaff } from "@/server/auth";
import { termReport, termsList } from "@/server/panel/reports";
import { xlsxResponse, xlsxSheet } from "@/server/panel/xlsx";

export async function GET(req: Request) {
  const user = await requireStaff(["admin", "manager", "staff", "executive"]);
  const termId = Number(new URL(req.url).searchParams.get("term")) || undefined;
  const term = (await termsList()).find((t) => t.id === termId);
  const r = await termReport(user, termId);

  const t = r.totals;
  const pair = (name: string, rows: readonly { label: string; value: number }[]) =>
    xlsxSheet(name, [{ header: name, width: 28 }, { header: "Sayı", width: 10 }], rows.map((x) => [x.label, x.value]));

  const sheets = [
    xlsxSheet(
      "Özet",
      [{ header: "Ölçüt", width: 28 }, { header: "Değer", width: 16 }],
      [
        ["Dönem", term?.name ?? "Tümü"],
        ["Müdürlük", user.directorate?.nameTr ?? "Tümü"],
        ["Başvuru", t.applications],
        ["Aktif başvuru", t.active],
        ["Kesin kayıt", t.enrolled],
        ["Tamamlayan", t.completed],
        ["İptal", t.cancelled],
        ["Bırakan / çıkarılan", t.dropped],
        ["Yedekte", t.waitlist],
        ["Kontenjan", t.capacity],
        ["Dolu yer", t.seats],
        ["Doluluk oranı", Math.round(t.occupancyRate * 1000) / 10],
        ["Bırakma oranı", Math.round(t.dropoutRate * 1000) / 10],
      ],
    ),
    xlsxSheet(
      "Doluluk",
      [
        { header: "Grup", width: 50 },
        { header: "Kontenjan", width: 12 },
        { header: "Dolu", width: 10 },
        { header: "Yedek", width: 10 },
        { header: "Kura bekleyen", width: 14 },
      ],
      r.occupancy.map((o) => [o.label, o.capacity, o.seats, o.waitlist, o.pending]),
    ),
    pair("Yaş", r.ageBands),
    pair("Cinsiyet", r.gender),
    pair("Mahalle", r.hoods),
    pair("Kanal", r.channel),
  ];
  const slug = (term?.name ?? "tum").toLocaleLowerCase("tr").replace(/[^a-z0-9ğüşıöç]+/g, "-");
  return xlsxResponse(sheets, `kurs-raporu-${slug}.xlsx`);
}
