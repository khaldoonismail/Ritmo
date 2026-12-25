import { NextResponse, type NextRequest } from "next/server";

// Maintenance mode ("Coming Soon" gate).
//
// - MAINTENANCE_MODE=true      → every page is rewritten to /maintenance and
//                                every API route answers 503.
// - OWNER_PREVIEW_KEY=...      → the owner opens /preview-access?key=<key>
//                                once: that browser gets a cookie and sees
//                                the whole site (pages and API) until it
//                                opens /preview-access?off (or 90 days pass).
//                                The cookie holds a hash of the key, never
//                                the key itself.
// - MAINTENANCE_BYPASS_SECRET  → the older way, still accepted: any URL with
//                                ?preview=<secret>; ?preview=off removes it.
//
// Everyone else sees Coming Soon. To launch: set MAINTENANCE_MODE=false (or
// remove it) and redeploy.

const BYPASS_COOKIE = "ritmo_preview";
const BYPASS_PARAM = "preview";
const OWNER_COOKIE = "ritmo_owner";
// Not secret: only tells the page to show the small "Owner preview" badge.
const OWNER_FLAG = "ritmo_owner_on";
const ACCESS_PATH = "/preview-access";
const MAINTENANCE_PATH = "/maintenance";
const MAX_AGE = 60 * 60 * 24 * 90;

// Pages that stay open while maintenance mode is on. Class Mode and Little
// Ritmo are standalone prototypes (public/class-mode.html,
// public/little-ritmo.html) teachers test before launch.
const ALWAYS_OPEN = new Set(["/class-mode", "/class-mode.html", "/little-ritmo", "/little-ritmo.html"]);
// What those pages load: the recorded sounds (public/sounds), the year-group
// table (public/data/curriculum.json) and the shared year picker (public/cm).
const ALWAYS_OPEN_PREFIXES = ["/sounds/", "/data/", "/cm/"];

async function ownerToken(key: string): Promise<string> {
  const data = new TextEncoder().encode(`ritmo-owner-preview:${key}`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

// Constant-time comparison of two strings of the same kind.
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function middleware(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  const enabled = process.env.MAINTENANCE_MODE === "true";
  const secret = process.env.MAINTENANCE_BYPASS_SECRET;
  const ownerKey = process.env.OWNER_PREVIEW_KEY;
  const secure = req.nextUrl.protocol === "https:";

  if (ALWAYS_OPEN.has(pathname) || ALWAYS_OPEN_PREFIXES.some((p) => pathname.startsWith(p))) return NextResponse.next();

  // /preview-access?key=<key> turns owner preview on for this browser;
  // /preview-access?off turns it off. Both go to the home page, so the key
  // doesn't stay in the address bar. A wrong key changes nothing and looks
  // like any other page under maintenance.
  if (pathname === ACCESS_PATH) {
    const home = new URL("/", req.url);
    if (searchParams.has("off")) {
      const res = NextResponse.redirect(home);
      res.cookies.delete(OWNER_COOKIE);
      res.cookies.delete(OWNER_FLAG);
      res.cookies.delete(BYPASS_COOKIE);
      return res;
    }
    const key = searchParams.get("key") ?? "";
    if (ownerKey && key && sameText(await ownerToken(key), await ownerToken(ownerKey))) {
      const res = NextResponse.redirect(home);
      res.cookies.set(OWNER_COOKIE, await ownerToken(ownerKey), { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: MAX_AGE });
      res.cookies.set(OWNER_FLAG, "1", { httpOnly: false, secure, sameSite: "lax", path: "/", maxAge: MAX_AGE });
      return res;
    }
    if (!enabled) return NextResponse.redirect(home);
    return NextResponse.rewrite(new URL(MAINTENANCE_PATH, req.url));
  }

  if (!enabled) {
    // Nothing to hide; don't leave the placeholder page reachable.
    if (pathname === MAINTENANCE_PATH) {
      return NextResponse.redirect(new URL("/", req.url));
    }
    return NextResponse.next();
  }

  // ?preview=<secret> sets the bypass cookie, ?preview=off clears it. Either
  // way, redirect to the same URL without the param so the secret doesn't
  // linger in the address bar / history.
  const previewParam = searchParams.get(BYPASS_PARAM);
  if (previewParam !== null) {
    const clean = req.nextUrl.clone();
    clean.searchParams.delete(BYPASS_PARAM);
    const res = NextResponse.redirect(clean);
    if (previewParam === "off") {
      res.cookies.delete(BYPASS_COOKIE);
    } else if (secret && previewParam === secret) {
      res.cookies.set(BYPASS_COOKIE, secret, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: MAX_AGE });
    }
    return res;
  }

  const ownerCookie = req.cookies.get(OWNER_COOKIE)?.value;
  const bypassed =
    (!!secret && req.cookies.get(BYPASS_COOKIE)?.value === secret) ||
    (!!ownerKey && !!ownerCookie && sameText(ownerCookie, await ownerToken(ownerKey)));
  if (bypassed) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Ritmo is under construction. Please check back soon." },
      { status: 503, headers: { "Retry-After": "86400" } }
    );
  }

  if (pathname === MAINTENANCE_PATH) return NextResponse.next();

  return NextResponse.rewrite(new URL(MAINTENANCE_PATH, req.url));
}

export const config = {
  // Everything except Next's build assets and the favicon.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
