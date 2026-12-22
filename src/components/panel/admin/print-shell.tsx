import Link from "next/link";
import { PrintButton } from "./print-button";
import { CERT_PRINT_CSS } from "./certificate";

export function PrintShell({ back, title, children }: { back: string; title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-muted/60 print:bg-white">
      <style>{CERT_PRINT_CSS}</style>
      <div className="no-print sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-background px-6 py-3">
        <div>
          <Link href={back} className="text-sm text-muted-foreground hover:text-foreground">Belgelere dön</Link>
          <p className="font-heading font-semibold">{title}</p>
        </div>
        <PrintButton label="Yazdır / PDF kaydet" />
      </div>
      <div className="overflow-x-auto py-8 print:p-0">{children}</div>
    </div>
  );
}
