'use server'

import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { env } from '@/lib/env'
import { one, tx } from '@/lib/db'
import { hashPassword, verifyPassword } from '@/lib/auth/password'
import { endLocalSession, requireUser, startLocalSession } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/auth/supabase'
import { changePasswordSchema, loginSchema, setupSchema } from '@/lib/validations'
import { fieldErrorsFrom, toErrorMessage, type ActionResult } from './helpers'

// Simple in-memory login throttle (per IP + email). Supabase Auth has its own limits.
const attempts = new Map<string, { n: number; until: number }>()
function throttle(key: string): string | null {
  const now = Date.now()
  const a = attempts.get(key)
  if (a && a.until > now && a.n >= 5) {
    return `Too many attempts. Try again in ${Math.ceil((a.until - now) / 60000)} minute(s).`
  }
  return null
}
function recordFailure(key: string) {
  const now = Date.now()
  const a = attempts.get(key)
  if (!a || a.until < now) attempts.set(key, { n: 1, until: now + 10 * 60000 })
  else a.n += 1
}

export async function ownerExists(): Promise<boolean> {
  const r = await one<{ n: number }>(`select count(*)::int n from profiles`)
  return (r?.n ?? 0) > 0
}

export async function login(_: unknown, input: unknown): Promise<ActionResult<{ redirect: string }>> {
  const parsed = loginSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Check your email and password.', fieldErrors: fieldErrorsFrom(parsed.error) }
  const { email, password } = parsed.data
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local'
  const key = `${ip}:${email}`
  const blocked = throttle(key)
  if (blocked) return { ok: false, error: blocked }

  try {
    if (env.authProvider === 'supabase') {
      const supabase = await createSupabaseServerClient()
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error || !data.user) {
        recordFailure(key)
        return { ok: false, error: 'Email or password is incorrect.' }
      }
      // First Supabase user becomes the owner; later users must be added by the owner.
      const existing = await one<{ is_active: boolean }>(`select is_active from profiles where id = $1`, [data.user.id])
      if (!existing) {
        const anyone = await ownerExists()
        if (anyone) {
          await supabase.auth.signOut()
          return { ok: false, error: 'This account does not have access to the dashboard.' }
        }
        await tx(null, q =>
          q.query(`insert into profiles (id, email, role) values ($1, $2, 'owner')`, [data.user.id, email]),
        )
      } else if (!existing.is_active) {
        await supabase.auth.signOut()
        return { ok: false, error: 'This account has been deactivated.' }
      }
      await tx(null, q => q.query(`update profiles set last_login_at = now() where id = $1`, [data.user.id]))
      return { ok: true, data: { redirect: '/' } }
    }

    const user = await one<{ id: string; password_hash: string | null; is_active: boolean }>(
      `select id, password_hash, is_active from profiles where lower(email) = $1`,
      [email],
    )
    const valid = user && user.is_active && (await verifyPassword(password, user.password_hash))
    if (!valid) {
      recordFailure(key)
      return { ok: false, error: 'Email or password is incorrect.' }
    }
    attempts.delete(key)
    await tx(null, q => q.query(`update profiles set last_login_at = now() where id = $1`, [user.id]))
    await startLocalSession(user.id)
    return { ok: true, data: { redirect: '/' } }
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) }
  }
}

/** Local mode only: create the single owner account on first run. */
export async function setupOwner(_: unknown, input: unknown): Promise<ActionResult<{ redirect: string }>> {
  if (env.authProvider !== 'local') return { ok: false, error: 'Owner setup is done in Supabase Auth.' }
  const parsed = setupSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Please fix the highlighted fields.', fieldErrors: fieldErrorsFrom(parsed.error) }
  try {
    if (await ownerExists()) return { ok: false, error: 'The owner account already exists. Please sign in.' }
    const hash = await hashPassword(parsed.data.password)
    const [row] = await tx(null, q =>
      q.query<{ id: string }>(
        `insert into profiles (email, full_name, role, password_hash) values ($1, $2, 'owner', $3) returning id`,
        [parsed.data.email, parsed.data.full_name, hash],
      ),
    )
    await startLocalSession(row.id)
    return { ok: true, data: { redirect: '/' } }
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) }
  }
}

export async function logout() {
  if (env.authProvider === 'supabase') {
    const supabase = await createSupabaseServerClient()
    await supabase.auth.signOut()
  } else {
    await endLocalSession()
  }
  redirect('/login')
}

export async function requestPasswordReset(_: unknown, input: unknown): Promise<ActionResult<null>> {
  const email = typeof input === 'object' && input && 'email' in input ? String((input as { email: unknown }).email).trim() : ''
  if (env.authProvider !== 'supabase') {
    return {
      ok: false,
      error:
        'This installation uses local sign-in. Stop the app and run "npm run owner:reset-password" on the computer where it is installed.',
    }
  }
  if (!/^\S+@\S+\.\S+$/.test(email)) return { ok: false, error: 'Enter a valid email', fieldErrors: { email: 'Enter a valid email' } }
  const supabase = await createSupabaseServerClient()
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${env.siteUrl}/auth/callback?next=/reset-password` })
  // Same response whether or not the account exists.
  return { ok: true, data: null, message: 'If that email has an account, a reset link is on its way.' }
}

export async function updatePassword(_: unknown, input: unknown): Promise<ActionResult<null>> {
  const user = await requireUser()
  const parsed = changePasswordSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Please fix the highlighted fields.', fieldErrors: fieldErrorsFrom(parsed.error) }
  try {
    if (env.authProvider === 'supabase') {
      const supabase = await createSupabaseServerClient()
      const { error } = await supabase.auth.updateUser({ password: parsed.data.password })
      if (error) return { ok: false, error: error.message }
    } else {
      const row = await one<{ password_hash: string }>(`select password_hash from profiles where id = $1`, [user.id])
      if (!(await verifyPassword(parsed.data.current, row?.password_hash ?? null)))
        return { ok: false, error: 'Current password is incorrect.', fieldErrors: { current: 'Incorrect password' } }
      const hash = await hashPassword(parsed.data.password)
      await tx(user.id, q => q.query(`update profiles set password_hash = $2, updated_at = now() where id = $1`, [user.id, hash]))
    }
    return { ok: true, data: null, message: 'Password updated' }
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) }
  }
}
