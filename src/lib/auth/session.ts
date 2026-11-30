import 'server-only'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { SignJWT, jwtVerify } from 'jose'
import { env } from '@/lib/env'
import { one } from '@/lib/db'
import { getAuthSecret } from './secret'
import { createSupabaseServerClient } from './supabase'

export const SESSION_COOKIE = 'abd_session'
const SESSION_DAYS = 14

export type SessionUser = {
  id: string
  email: string
  fullName: string | null
  role: 'owner' | 'viewer'
}

type ProfileRow = {
  id: string
  email: string
  full_name: string | null
  role: 'owner' | 'viewer'
  is_active: boolean
}

async function profileById(id: string) {
  return one<ProfileRow>(
    `select id, email, full_name, role, is_active from profiles where id = $1`,
    [id],
  )
}

const toUser = (p: ProfileRow): SessionUser => ({
  id: p.id,
  email: p.email,
  fullName: p.full_name,
  role: p.role,
})

/*
 * Profiles change rarely, so they are kept for a short time per server instance. This saves a
 * database round trip on every page. The database still checks the owner on every query (RLS /
 * app_sql), so a deactivated account loses data access immediately; only the cached name/role
 * shown in the UI can be up to PROFILE_TTL_MS old.
 */
const PROFILE_TTL_MS = 60_000
const profileCache = new Map<string, { p: ProfileRow | null; at: number }>()

/** Call after changing a profile (name, role, active) so the next request reloads it. */
export function forgetProfile(id: string) {
  profileCache.delete(id)
}

/** Current signed-in user, verified on the server. Cached per request. */
export const getUser = cache(async (): Promise<SessionUser | null> => {
  if (env.authProvider === 'supabase') {
    const supabase = await createSupabaseServerClient()
    // getClaims verifies the session JWT locally (signing keys are cached), unlike getUser,
    // which calls Supabase Auth on every request.
    const { data, error } = await supabase.auth.getClaims()
    const uid = data?.claims?.sub
    if (error || !uid) return null
    const hit = profileCache.get(uid)
    let p: ProfileRow | null
    if (hit && Date.now() - hit.at < PROFILE_TTL_MS) p = hit.p
    else {
      // Without a direct database connection the profile comes from app_me() (RLS-safe).
      p = env.databaseUrl
        ? await profileById(uid)
        : (((await supabase.rpc('app_me')).data as ProfileRow[] | null)?.[0] ?? null)
      profileCache.set(uid, { p, at: Date.now() })
    }
    return p && p.is_active ? toUser(p) : null
  }
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, getAuthSecret(), { algorithms: ['HS256'] })
    if (!payload.sub) return null
    const p = await profileById(payload.sub)
    return p && p.is_active ? toUser(p) : null
  } catch {
    return null
  }
})

export async function requireUser(): Promise<SessionUser> {
  const user = await getUser()
  if (!user) redirect('/login')
  return user
}

/** Mutations need the owner role (a future read-only "viewer" cannot change data). */
export async function requireOwner(): Promise<SessionUser> {
  const user = await requireUser()
  if (user.role !== 'owner') throw new Error('You do not have permission to change data.')
  return user
}

export async function startLocalSession(userId: string) {
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(getAuthSecret())
  const store = await cookies()
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  })
}

export async function endLocalSession() {
  const store = await cookies()
  store.delete(SESSION_COOKIE)
}
