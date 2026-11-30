import { redirect } from 'next/navigation'
import { ResetForm } from '@/components/auth/auth-forms'
import { getUser } from '@/lib/auth/session'

export const metadata = { title: 'New password' }

export default async function ResetPasswordPage() {
  // Reached from the emailed link after /auth/callback created a session.
  if (!(await getUser())) redirect('/login')
  return <ResetForm />
}
