import type { PrintableCert } from "@/server/panel/certificates";

const d = (iso: string) => iso.split("-").reverse().join(".");

/** One A4 landscape certificate. Sized in mm so print matches the preview. */
export function Certificate({ c, org }: { c: PrintableCert; org: { name: string; logo: string } }) {
  return (
    <article className="cert relative mx-auto flex h-[210mm] w-[297mm] flex-col bg-white p-[14mm] text-basalt">
      <div className="absolute inset-[8mm] rounded-[3mm] border-[0.6mm] border-vine/70" aria-hidden />
      <div className="absolute inset-[10mm] rounded-[2mm] border-[0.25mm] border-vine/40" aria-hidden />
      <header className="relative flex items-center gap-4 px-[10mm] pt-[6mm]">
        {/* eslint-disable-next-line @next/next/no-img-element -- print page, plain img keeps it simple */}
        <img src={org.logo} alt="" className="h-[18mm] w-[18mm] object-contain" />
        <div>
          <p className="font-heading text-[6mm] font-bold leading-tight">{org.name}</p>
          <p className="text-[3.6mm] text-muted-foreground">{c.directorate}</p>
        </div>
      </header>
      <div className="relative flex flex-1 flex-col items-center justify-center px-[20mm] text-center">
        <p className="font-heading text-[13mm] leading-none font-extrabold tracking-tight text-vine-ink">{c.type}</p>
        <p className="mt-[9mm] text-[4.2mm] text-muted-foreground">Bu belge</p>
        <p className="mt-[2mm] border-b-[0.3mm] border-basalt/30 px-[10mm] pb-[2mm] font-heading text-[10mm] font-bold">{c.fullName}</p>
        <p className="mt-[6mm] max-w-[200mm] text-[4.6mm] leading-relaxed">
          adına, {d(c.classesStart)} - {d(c.classesEnd)} tarihleri arasında
          {c.center ? ` ${c.center} bünyesinde` : ""} düzenlenen <strong>{c.course}</strong> kursunu
          {c.hours ? ` toplam ${c.hours} saat olarak` : ""} başarıyla tamamladığı için verilmiştir.
        </p>
      </div>
      <footer className="relative flex items-end justify-between px-[10mm] pb-[4mm]">
        <div className="flex gap-[18mm]">
          {["Eğitmen", "Müdürlük Müdürü"].map((s) => (
            <div key={s} className="w-[55mm] border-t-[0.3mm] border-basalt/50 pt-[1.5mm] text-center text-[3.4mm] text-muted-foreground">
              {s}
            </div>
          ))}
        </div>
        <div className="flex items-end gap-[4mm] text-right">
          <div className="text-[3.1mm] leading-snug text-muted-foreground">
            <p>Belge no: <span className="font-semibold text-basalt">{c.number}</span></p>
            <p>Doğrulama kodu: <span className="font-mono text-basalt">{c.verifyCode}</span></p>
            <p>Düzenlenme: {c.issuedAt.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })}</p>
            <p>Doğrulamak için QR kodu okutun.</p>
          </div>
          <div className="h-[26mm] w-[26mm]" dangerouslySetInnerHTML={{ __html: c.qrSvg }} />
        </div>
      </footer>
    </article>
  );
}

export const CERT_PRINT_CSS = `
@page { size: A4 landscape; margin: 0; }
@media print {
  html, body { background: #fff !important; }
  .cert { page-break-after: always; break-after: page; }
  .cert:last-child { page-break-after: auto; break-after: auto; }
}
@media screen {
  .cert { box-shadow: 0 1px 3px rgba(29,38,41,.12), 0 8px 24px rgba(29,38,41,.08); margin-bottom: 24px; }
}
`;
