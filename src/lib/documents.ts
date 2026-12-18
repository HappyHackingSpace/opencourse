// Mirrors the server limits in src/server/uploads.ts, which re-checks every file.
export const MAX_FILES = 3;
export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const FILE_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
export const FILE_ACCEPT = "application/pdf,image/*";

/**
 * Phone photos are often 4 to 8 MB, or HEIC on iPhones. Re-encoding them as a JPEG of at most
 * 2000 px keeps them readable and under the upload limit. Anything the browser cannot decode is
 * returned as is and rejected by the type check.
 */
export async function shrinkImage(f: File): Promise<File> {
  if (!f.type.startsWith("image/") || (f.size <= MAX_FILE_BYTES && FILE_TYPES.includes(f.type))) return f;
  try {
    const bmp = await createImageBitmap(f);
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob ? new File([blob], f.name.replace(/\.[^.]*$/, "") + ".jpg", { type: "image/jpeg" }) : f;
  } catch {
    return f;
  }
}

export type FileProblem = "bad_type" | "too_big" | "too_many";

/** Shrinks what can be shrunk and keeps what fits; reports the last problem met. */
export async function acceptFiles(current: File[], picked: File[]): Promise<{ files: File[]; problem: FileProblem | null }> {
  let problem: FileProblem | null = null;
  const ok = (await Promise.all(picked.map(shrinkImage))).filter((f) => {
    if (!FILE_TYPES.includes(f.type)) problem = "bad_type";
    else if (f.size > MAX_FILE_BYTES) problem = "too_big";
    else return true;
    return false;
  });
  const next = [...current, ...ok];
  if (next.length > MAX_FILES) problem = "too_many";
  return { files: next.slice(0, MAX_FILES), problem };
}

export const sizeText = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
