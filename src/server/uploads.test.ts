import { describe, expect, it } from "vitest";
import { MAX_DOCUMENT_BYTES, prepareDocuments, sniffImage } from "./uploads";

const bytes = (s: string, pad = 16) => new Uint8Array([...Buffer.from(s, "latin1"), ...new Array(pad).fill(0)]);

describe("sniffImage", () => {
  it("recognises PNG, JPEG and WebP by their first bytes", () => {
    expect(sniffImage(bytes("\x89PNG\r\n\x1a\n"))).toBe("image/png");
    expect(sniffImage(bytes("\xff\xd8\xff\xe0"))).toBe("image/jpeg");
    expect(sniffImage(bytes("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
  });
  it("rejects SVG and anything else, whatever the file claims to be", () => {
    expect(sniffImage(bytes('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).toBeNull();
    expect(sniffImage(bytes("GIF89a"))).toBeNull();
    expect(sniffImage(new Uint8Array())).toBeNull();
  });
});

const file = (content: Uint8Array, name: string, type = "application/octet-stream") => new File([content as Uint8Array<ArrayBuffer>], name, { type });

describe("prepareDocuments", () => {
  it("accepts a PDF and an image and keeps a clean name with the real extension", async () => {
    const r = await prepareDocuments([file(bytes("%PDF-1.7"), "../../etc/rapor.exe"), file(bytes("\xff\xd8\xff\xe0"), "kimlik.png")]);
    expect(r).toMatchObject({ ok: true, docs: [{ name: "etcrapor.pdf", type: "application/pdf" }, { name: "kimlik.jpg", type: "image/jpeg" }] });
  });
  it("ignores empty file inputs", async () => {
    expect(await prepareDocuments([file(new Uint8Array(), "")])).toEqual({ ok: true, docs: [] });
  });
  it("rejects HTML dressed up as a PDF, too many files and oversized files", async () => {
    expect(await prepareDocuments([file(bytes("<html><script>"), "a.pdf", "application/pdf")])).toEqual({ ok: false, error: "bad_type" });
    const pdf = file(bytes("%PDF-1.7"), "a.pdf");
    expect(await prepareDocuments([pdf, pdf, pdf, pdf])).toEqual({ ok: false, error: "too_many" });
    expect(await prepareDocuments([file(new Uint8Array(MAX_DOCUMENT_BYTES + 1), "big.pdf")])).toEqual({ ok: false, error: "too_big" });
  });
});
