import type { NextConfig } from "next";

const secure = process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "true";

// The CSP is per-request (nonce) and set in src/proxy.ts; these apply to every response.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(secure ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
];

// Paths from before the English rename and the move from /panel to /dashboard. The first deployment printed certificates whose QR codes point
// to /<locale>/belge/<code> and sent SMS links with these paths, so they must keep working.
const L = ":locale([a-z]{2,3})";
const legacy: [string, string][] = [
  [`/${L}/kurslar/:path*`, "/:locale/courses/:path*"],
  [`/${L}/basvurularim`, "/:locale/my-applications"],
  [`/${L}/basvuru/:path*`, "/:locale/apply/:path*"],
  [`/${L}/belge/:path*`, "/:locale/certificate/:path*"],
  [`/${L}/bilgi/sss`, "/:locale/info/faq"],
  [`/${L}/bilgi/sartname`, "/:locale/info/terms"],
  [`/${L}/bilgi/basvuru-sartlari`, "/:locale/info/eligibility"],
  [`/${L}/bilgi/kvkk`, "/:locale/info/privacy"],
  [`/${L}/bilgi/iletisim`, "/:locale/info/contact"],
  [`/${L}/duyurular`, "/:locale/announcements"],
  [`/${L}/merkezler/:path*`, "/:locale/centers/:path*"],
  [`/${L}/mudurlukler/:path*`, "/:locale/directorates/:path*"],
  ["/panel/giris", "/login"],
  ["/panel/ayarlar", "/dashboard/settings"],
  ["/panel/hesap", "/dashboard/account"],
  ["/panel/basvurular/:path*", "/dashboard/applications/:path*"],
  ["/panel/belgeler", "/dashboard/certificates"],
  ["/panel/duyurular/yeni", "/dashboard/announcements/new"],
  ["/panel/duyurular/:path*", "/dashboard/announcements/:path*"],
  ["/panel/kursiyerler/:path*", "/dashboard/trainees/:path*"],
  ["/panel/kurslar/donemler", "/dashboard/courses/terms"],
  ["/panel/kurslar/grup", "/dashboard/courses/group"],
  ["/panel/kurslar/yeni", "/dashboard/courses/new"],
  ["/panel/kurslar/:path*", "/dashboard/courses/:path*"],
  ["/panel/masa", "/dashboard/desk"],
  ["/panel/raporlar/excel", "/dashboard/reports/export"],
  ["/panel/raporlar", "/dashboard/reports"],
  ["/panel/yoklama/:path*", "/dashboard/attendance/:path*"],
  ["/panel/yazdir/belge/:path*", "/dashboard/print/certificate/:path*"],
  ["/panel/yazdir/grup/:path*", "/dashboard/print/group/:path*"],
  ["/panel/login", "/login"],
  ["/panel", "/dashboard"],
  ["/panel/:path*", "/dashboard/:path*"],
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  experimental: {
    // Application documents: up to 3 files of 2 MB (src/server/uploads.ts) plus multipart overhead.
    serverActions: { bodySizeLimit: "7mb" },
  },
  async redirects() {
    return legacy.map(([source, destination]) => ({ source, destination, permanent: true }));
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // Lets the Dockerized screenshot browser load dev assets.
  allowedDevOrigins: ["host.docker.internal"],
  serverExternalPackages: ["@libsql/client", "libsql"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
