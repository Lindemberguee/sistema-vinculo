import { NextResponse, type NextRequest } from "next/server";

/**
 * Host-based tenant routing.
 *
 *   <base>/www.<base> → marketing
 *   app.<base>        → /panel/*   (dashboard; auth guards inside)
 *   admin.<base>      → /admin/*   (platform back-office)
 *   <slug>.<base>     → /sites/<host>/*   (public campaign pages)
 *   custom domain     → /sites/<host>/*
 *
 * DB lookups are NOT done here (Edge). The rewrite carries the raw host in a
 * header; RSC loaders under /sites resolve it via resolveTenant().
 *
 * NOTE: the folder must NOT be `_sites` — an underscore-prefixed folder is a
 * Next.js "private folder" and is excluded from routing, which 404s every
 * public page.
 */
const BASE_DOMAIN = (process.env.APP_BASE_DOMAIN ?? "localhost:3000").toLowerCase();
// Vercel's generated deployment URL is not the same as APP_BASE_DOMAIN. Treat
// it as the marketing host too, so a fresh deployment does not get mistaken
// for an organization tenant before a custom domain is configured.
const VERCEL_DEPLOYMENT_HOST = (
  (process.env.VERCEL_URL ?? "").replace(/^https?:\/\//, "").split(":")[0] ?? ""
).toLowerCase();
const AUTH_PATHS = new Set(["/login", "/forgot", "/reset", "/register", "/verify"]);

export const config = {
  matcher: ["/((?!_next/|api/|favicon.ico|robots.txt|sitemap.xml).*)"],
};

export function middleware(req: NextRequest) {
  const rawHost = (req.headers.get("host") ?? "").toLowerCase();
  const host = rawHost.split(":")[0]!;
  const base = BASE_DOMAIN.split(":")[0]!;
  const url = req.nextUrl.clone();
  const isMarketingHost =
    host === base ||
    host === `www.${base}` ||
    (VERCEL_DEPLOYMENT_HOST !== "" && host === VERCEL_DEPLOYMENT_HOST);

  // The bare/base domain is the public marketing surface at `/`. Keep the
  // panel on the app subdomain, while preserving the existing local-dev
  // convenience where every non-root path on localhost maps to `/panel`.
  const isPanel = host === `app.${base}` || (isMarketingHost && url.pathname !== "/");
  const isAdmin = host === `admin.${base}`;

  // Keep the root of the base domain on the marketing home. Every other
  // surface continues through the host-based rewrites below.
  if (isMarketingHost && url.pathname === "/") {
    return NextResponse.next();
  }

  if (isAdmin) {
    // `/panel` belongs to the dashboard host. Send a mistakenly pasted panel
    // URL to the back-office home instead of rewriting it to the nonexistent
    // `/admin/panel` route.
    if (url.pathname === "/panel") {
      url.pathname = "/admin";
      return NextResponse.redirect(url);
    }
    if (AUTH_PATHS.has(url.pathname)) {
      // The shared login screen normally falls back to `/panel`. On the admin
      // host its successful destination must be the back-office route.
      if (url.pathname === "/login" && !url.searchParams.has("callbackUrl")) {
        url.searchParams.set("callbackUrl", "/admin");
      }
      url.pathname = `/panel${url.pathname}`;
      return NextResponse.rewrite(url);
    }
    if (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) {
      return NextResponse.rewrite(url);
    }
    url.pathname = `/admin${url.pathname === "/" ? "" : url.pathname}`;
    return NextResponse.rewrite(url);
  }

  if (isPanel) {
    if (url.pathname === "/panel" || url.pathname.startsWith("/panel/")) {
      return NextResponse.rewrite(url);
    }
    url.pathname = `/panel${url.pathname === "/" ? "" : url.pathname}`;
    return NextResponse.rewrite(url);
  }

  // Public tenant site (subdomain or custom domain).
  url.pathname = `/sites/${rawHost}${url.pathname}`;
  const res = NextResponse.rewrite(url);
  res.headers.set("x-tenant-host", rawHost);
  return res;
}
