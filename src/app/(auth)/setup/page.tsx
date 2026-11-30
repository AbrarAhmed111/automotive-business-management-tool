import { redirect } from 'next/navigation'
import { SetupForm } from '@/components/auth/auth-forms'
import { ownerExists } from '@/lib/actions/auth'
import { env } from '@/lib/env'

export const metadata = { title: 'Set up' }
export const dynamic = 'force-dynamic'

export default async function SetupPage() {
  if (env.authProvider !== 'local' || (await ownerExists())) redirect('/login')
  return <SetupForm />
}
