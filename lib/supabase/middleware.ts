import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/supabase/session";

/**
 * Requests that must NOT pay for an auth round trip.
 *
 * `updateSession` runs on every matched request and calls Supabase Auth
 * (`/auth/v1/user`) — a real network hop. Server actions were paying it twice:
 * once here and once inside the action's own `getAuthed()`. An action (and a
 * route handler) can refresh the session cookie itself — unlike an RSC render,
 * writing cookies there is allowed — so the middleware pass is pure overhead.
 * Document / RSC navigations keep it: that is the only place the rotated cookie
 * can be written back, and the only place the redirect below matters.
 */
export function skipsAuth(request: NextRequest): boolean {
  // Server action POST — carries the Next-Action header.
  if (request.headers.get("next-action")) return true;
  // Route handlers authenticate themselves (or use the service role).
  if (request.nextUrl.pathname.startsWith("/api/")) return true;
  return false;
}

/**
 * Routes a signed-out visitor is redirected away from. Every top-level route
 * under `app/(app)/` MUST be listed here — a missing entry renders the app
 * shell to anyone (see middleware.test.ts, which enforces this).
 */
export const PROTECTED_PREFIXES = [
  "/dashboard",
  "/budget",
  "/net-worth",
  "/debt",
  "/goals",
  "/wealth",
  "/chat",
  "/profile",
  "/activity",
  "/sms",
  "/support",
  "/transactions",
  "/notifications",
  "/reports",
  "/whats-new",
  "/wrapped",
  "/onboarding",
  // Admin portal. The allowlist check itself lives in lib/admin/guard.ts and
  // 404s non-admins; this only spares a signed-out visitor a blank render.
  "/admin",
] as const;

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  if (skipsAuth(request)) return supabaseResponse;

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refreshes the token if needed and verifies it locally against the cached
  // JWKS — no round trip to Supabase Auth on projects with signing keys.
  const user = await getSessionUser(supabase);

  // Redirect logic: simple protection for /auth vs app routes
  const isAuthRoute = request.nextUrl.pathname.startsWith("/auth");
  const isProtectedAppRoute = isProtectedPath(request.nextUrl.pathname);

  if (!user && isProtectedAppRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/login";
    return NextResponse.redirect(url);
  }

  if (user && isAuthRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
