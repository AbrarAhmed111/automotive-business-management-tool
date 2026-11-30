import { requireUser } from '@/lib/auth/session'
import { attentionCount, getSettings } from '@/lib/data'
import { AppShell } from '@/components/layout/app-shell'
import { FormHostProvider } from '@/components/forms/form-host'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser()
  const [settings, attention] = await Promise.all([getSettings(), attentionCount()])
  return (
    <FormHostProvider>
      <AppShell user={user} businessName={settings.business_name} attention={attention}>
        {children}
      </AppShell>
    </FormHostProvider>
  )
}
