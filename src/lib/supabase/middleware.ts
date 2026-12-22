import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// /api/feeds: data feed links carry their own key, checked by the database
// (docs/SPEC.md thing 19); other teams' Excel and Power BI have no sign-in.
// "/manifest.webmanifest" only names the tool and its icon for a phone's home
// screen (plan 081); a browser asks for it without the sign-in cookie.
const PUBLIC_PATHS = [
  "/login",
  "/auth",
  "/forgot-password",
  "/reset-password",
  "/api/feeds/",
  "/manifest.webmanifest",
];

/**
 * Session refresh, called from src/middleware.ts on every request. Auth
 * *enforcement* lives in the (app) layout gate and in the DAL guards — this
 * only keeps the session cookie fresh and bounces anonymous users to /login.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Do not run code between createServerClient and supabase.auth.getClaims() —
  // a mistake here can cause users to be randomly logged out.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;

  const isPublic = PUBLIC_PATHS.some((p) => request.nextUrl.pathname.startsWith(p));
  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  // "/" only sends a signed-in person on to the cases list. Answered here, it
  // costs no screen: the free hosting plan counts every request's processing
  // (DECISIONS 0068), and the first one after typing the address is the heaviest.
  if (user && request.nextUrl.pathname === "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/cases";
    const onward = NextResponse.redirect(url);
    // keep a session cookie refreshed on this request
    supabaseResponse.cookies.getAll().forEach((cookie) => onward.cookies.set(cookie));
    return onward;
  }

  return supabaseResponse;
}
