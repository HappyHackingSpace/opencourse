import "server-only";
import writeXlsxFile, { type Cell, type FileContent, type Sheet as LibSheet } from "write-excel-file/node";

type Sheet = LibSheet<FileContent>;

export type XlsxColumn = { header: string; width: number };

/** One sheet with a bold, frozen header row. */
export function xlsxSheet(name: string, columns: XlsxColumn[], rows: Cell[][]): Sheet {
  return {
    sheet: name,
    data: [columns.map((c) => ({ value: c.header, fontWeight: "bold" as const })), ...rows],
    columns: columns.map((c) => ({ width: c.width })),
    stickyRowsCount: 1,
  };
}

export async function xlsxResponse(sheets: Sheet[], fileName: string) {
  const buf = await writeXlsxFile(sheets).toBuffer();
  const ascii = fileName.normalize("NFKD").replace(/[^\x20-\x7e]/g, "").replace(/["\\]/g, "");
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      // Exports hold personal data: never let a proxy or the browser cache them.
      "Cache-Control": "no-store",
    },
  });
}
