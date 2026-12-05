import { NextResponse } from 'next/server';
import { getAnythingSession } from '@anything/sdk/auth';

export async function middleware(request) {
  if (request.nextUrl.pathname.startsWith('/dashboard')) {
    const session = await getAnythingSession(request, {
      projectId: process.env.ANYTHING_PROJECT_ID,
      secret: process.env.CREATE_AUTH_SECRET,
    });

    if (!session?.userId) {
      return NextResponse.redirect(new URL('/', request.url));
    }

    const headers = new Headers(request.headers);
    headers.set('x-create-session', session.token);
    headers.set('x-create-user', session.userId);
    return NextResponse.next({ request: { headers } });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/api/projects/:path*'],
};
