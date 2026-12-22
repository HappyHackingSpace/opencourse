import { readLogo } from "@/server/uploads";

export async function GET(req: Request) {
  const logo = await readLogo();
  if (!logo) return Response.redirect(new URL("/logo-placeholder.svg", req.url), 302);
  return new Response(new Uint8Array(logo.bytes), {
    headers: {
      "Content-Type": logo.type,
      // Links carry ?v=<version>, so a new upload gets a new URL and this copy can be cached for good.
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
