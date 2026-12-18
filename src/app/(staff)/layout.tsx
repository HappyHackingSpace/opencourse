import type { Metadata } from "next";
import "../globals.css";
import { bodyFont, displayFont } from "../fonts";
import { Toaster } from "@/components/ui/sonner";
import { getSettings, shortName } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: { default: "Müdürlük paneli", template: `%s | ${shortName(await getSettings())} Kurs Paneli` },
    robots: { index: false, follow: false },
  };
}

export default function PanelRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" className={`${bodyFont.variable} ${displayFont.variable} h-full antialiased`}>
      <body className="min-h-full bg-background">
        {children}
        <Toaster position="top-right" richColors />
      </body>
    </html>
  );
}
