import { redirect } from 'next/navigation'
import { LoginForm } from '@/components/auth/auth-forms'
import { getUser } from '@/lib/auth/session'
import { ownerExists } from '@/lib/actions/auth'
import { env } from '@/lib/env'

export const metadata = { title: 'Sign in' }

export default async function LoginPage() {
  if (await getUser()) redirect('/')
  if (env.authProvider === 'local' && !(await ownerExists())) redirect('/setup')
  return <LoginForm canReset={env.authProvider === 'supabase'} />
}
