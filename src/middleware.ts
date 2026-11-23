import { withAuth } from 'next-auth/middleware';

// Coarse gate: signed-out visitors go to /login. Fine-grained role checks happen in
// pages (requirePageUser) and route handlers (requireApiUser).
export default withAuth({ pages: { signIn: '/login' } });

export const config = {
  matcher: [
    '/calendar/:path*',
    '/events/:path*',
    '/review/:path*',
    '/expenses/:path*',
    '/dashboard/:path*',
    '/archive/:path*',
    '/admin/:path*',
    '/forbidden',
  ],
};
