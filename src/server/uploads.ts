import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

// Uploads live next to the SQLite file, so they sit on the same persistent volume and backup.
const dir = () => {
  const url = process.env.DATABASE_URL ?? "file:./data/app.db";
  return join(url.startsWith("file:") ? dirname(url.slice("file:".length)) : "./data", "uploads");
};

export const LOGO_TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" } as const;
export type LogoType = keyof typeof LOGO_TYPES;
// Kept small so the logo form posts quickly; the action body limit itself is in next.config.ts.
export const MAX_LOGO_BYTES = 500 * 1024;

/**
 * Detects the image type from its first bytes instead of trusting the browser's claim. SVG is not
 * accepted: served from our own origin it could run scripts.
 */
export function sniffImage(b: Uint8Array): LogoType | null {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 12 && String.fromCharCode(...b.subarray(0, 4)) === "RIFF" && String.fromCharCode(...b.subarray(8, 12)) === "WEBP")
    return "image/webp";
  return null;
}

export async function saveLogo(bytes: Uint8Array, type: LogoType) {
  const path = join(dir(), "logo");
  await mkdir(dirname(path), { recursive: true });
  await writeFile(`${path}.tmp`, bytes);
  await writeFile(`${path}.type`, type);
  await rename(`${path}.tmp`, path);
}

export async function readLogo(): Promise<{ bytes: Buffer; type: LogoType } | null> {
  const path = join(dir(), "logo");
  try {
    const [bytes, type] = await Promise.all([readFile(path), readFile(`${path}.type`, "utf8")]);
    return type in LOGO_TYPES ? { bytes, type: type as LogoType } : null;
  } catch {
    return null;
  }
}

export const DOCUMENT_TYPES = { ...LOGO_TYPES, "application/pdf": "pdf" } as const;
export type DocumentType = keyof typeof DOCUMENT_TYPES;
// Three files of this size stay under the server action body limit set in next.config.ts.
export const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024;
export const MAX_DOCUMENTS = 3;

export function sniffDocument(b: Uint8Array): DocumentType | null {
  if (b.length > 5 && String.fromCharCode(...b.subarray(0, 5)) === "%PDF-") return "application/pdf";
  return sniffImage(b);
}

export type PreparedDocument = { name: string; type: DocumentType; bytes: Uint8Array };
export type DocumentError = "too_many" | "too_big" | "bad_type";

/** Checks uploaded files by their content, not their claimed type, and keeps a safe display name. */
export async function prepareDocuments(files: File[]): Promise<{ ok: true; docs: PreparedDocument[] } | { ok: false; error: DocumentError }> {
  const real = files.filter((f) => f.size > 0);
  if (real.length > MAX_DOCUMENTS) return { ok: false, error: "too_many" };
  const docs: PreparedDocument[] = [];
  for (const f of real) {
    if (f.size > MAX_DOCUMENT_BYTES) return { ok: false, error: "too_big" };
    const bytes = new Uint8Array(await f.arrayBuffer());
    const type = sniffDocument(bytes);
    if (!type) return { ok: false, error: "bad_type" };
    const base = f.name.replace(/[\\/\x00-\x1f]/g, "").replace(/\.[^.]*$/, "").replace(/^[.\s]+/, "").trim().slice(0, 80) || "belge";
    docs.push({ name: `${base}.${DOCUMENT_TYPES[type]}`, type, bytes });
  }
  return { ok: true, docs };
}
