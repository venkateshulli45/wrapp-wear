import { getSessionCookie } from 'better-auth/cookies';
// Proxy requires NextResponse.next() / redirect — not an API route.
// biome-ignore lint/style/noRestrictedImports: Next.js proxy API
import { type NextRequest, NextResponse } from 'next/server';

// Signed-in visitors on /login and /sign-up are sent on by those pages themselves (checking the
// session), so a stale cookie can't cause a redirect loop here.
const PROTECTED_ROUTES = ['/dashboard', '/account', '/checkout', '/wishlist', '/admin'];
/** Admin pages that must open without a session (they check the session themselves). */
const PUBLIC_ADMIN_ROUTES = ['/admin/login', '/admin/two-factor', '/admin/invite', '/admin/forbidden'];

const matches = (pathname: string, routes: string[]) =>
  routes.some((route) => pathname === route || pathname.startsWith(`${route}/`));

/**
 * Auth-aware proxy (Next.js 16+, formerly middleware).
 * Cookie presence is only a fast gate; always validate the session on the server
 * for protected data (see `requireUser()` in lib/session.ts and `requireStaff()` in lib/authz.ts).
 */
export function proxy(request: NextRequest) {
  const hasSession = Boolean(getSessionCookie(request));
  const { pathname, search } = request.nextUrl;
  const isAdmin = matches(pathname, ['/admin']);

  if (matches(pathname, PROTECTED_ROUTES) && !matches(pathname, PUBLIC_ADMIN_ROUTES) && !hasSession) {
    const loginUrl = new URL(isAdmin ? '/admin/login' : '/login', request.url);
    loginUrl.searchParams.set('next', `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/account/:path*', '/checkout/:path*', '/wishlist/:path*', '/admin/:path*'],
};
