import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'

/*
 * Optimistic gate only: sends signed-out visitors to /login quickly and keeps
 * Supabase sessions fresh. Real authorization happens on the server in every
 * layout, page, server action and route handler (requireUser / getUser).
 */
const PUBLIC = ['/login', '/setup', '/forgot-password', '/reset-password', '/auth/callback']

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const isPublic = PUBLIC.some(p => pathname === p || pathname.startsWith(p + '/'))
  let response = NextResponse.next({ request })
  let signedIn = false

  if (process.env.AUTH_PROVIDER === 'supabase') {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
      {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll: list => {
            list.forEach(({ name, value }) => request.cookies.set(name, value))
            response = NextResponse.next({ request })
            list.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
          },
        },
      },
    )
    const { data } = await supabase.auth.getClaims()
    signedIn = !!data?.claims
  } else {
    signedIn = request.cookies.has('abd_session')
  }

  if (!signedIn && !isPublic && !pathname.startsWith('/api/')) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    return NextResponse.redirect(url)
  }
  response.headers.set('X-Robots-Tag', 'noindex, nofollow')
  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|robots.txt|icon.svg).*)'],
}
