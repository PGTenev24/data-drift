import NextAuth from 'next-auth';
import { NextResponse } from 'next/server';
import { authConfig } from './server/auth.config';

const { auth } = NextAuth(authConfig);

const NEEDS_LOGIN = ['/park', '/session', '/history', '/vehicles', '/receipt', '/admin', '/inspector'];

/** Пренасочва невлезлите към входа и пази /admin и /inspector по роля. API-тата проверяват сами. */
export default auth((req) => {
  const { pathname, search } = req.nextUrl;
  const user = req.auth?.user;
  const protectedPath = NEEDS_LOGIN.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!protectedPath) return NextResponse.next();

  if (!user) {
    const url = new URL('/login', req.nextUrl);
    url.searchParams.set('next', pathname + search);
    return NextResponse.redirect(url);
  }
  if (pathname.startsWith('/admin') && user.role !== 'admin') {
    return NextResponse.redirect(new URL('/', req.nextUrl));
  }
  if (pathname.startsWith('/inspector') && user.role !== 'inspector' && user.role !== 'admin') {
    return NextResponse.redirect(new URL('/', req.nextUrl));
  }
  return NextResponse.next();
});

export const config = {
  matcher: [
    '/park/:path*',
    '/session/:path*',
    '/history/:path*',
    '/vehicles/:path*',
    '/receipt/:path*',
    '/admin/:path*',
    '/inspector/:path*',
  ],
};
