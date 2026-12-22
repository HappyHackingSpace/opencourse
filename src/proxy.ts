import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, isLocale } from "@/i18n/config";

const secure = process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "true";

/**
 * Per-request nonce CSP (every page is dynamically rendered, so Next.js stamps the nonce on its own
 * scripts). Styles allow 'unsafe-inline' because the per-branch themes are inline style attributes,
 * which a nonce cannot cover. The only third-party content is the OpenStreetMap embed on center pages.
 */
function csp(nonce: string) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "frame-src https://www.openstreetmap.org",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(secure ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

/** Sends bare public paths to the visitor's last chosen language (cookie, default Turkish) and sets the CSP. */
// Staff pages live outside the language prefix; "panel" is the old staff path, redirected in next.config.ts.
const UNPREFIXED = new Set(["dashboard", "login", "setup", "panel"]);

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const first = pathname.split("/")[1];
  if (!UNPREFIXED.has(first) && !isLocale(first)) {
    const saved = req.cookies.get("lang")?.value;
    const url = req.nextUrl.clone();
    url.pathname = `/${isLocale(saved) ? saved : defaultLocale}${pathname === "/" ? "" : pathname}`;
    return NextResponse.redirect(url);
  }
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = csp(nonce);
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", policy);
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set("Content-Security-Policy", policy);
  return res;
}

export const config = {
  matcher: [
    {
      // Pages only: API routes, Next internals and files with an extension (logo, icons) are skipped.
      source: "/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
