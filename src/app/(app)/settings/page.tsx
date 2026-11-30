import Link from 'next/link'
import { Database, Download, HardDrive, ShieldCheck, Upload } from 'lucide-react'
import { getLists, getSettings } from '@/lib/data'
import { requireUser } from '@/lib/auth/session'
import { env } from '@/lib/env'
import { PageHeader } from '@/components/common'
import { Panel } from '@/components/dashboard/kpi'
import { Button } from '@/components/ui/button'
import {
  BusinessSettingsForm,
  CategoriesEditor,
  ChangePasswordForm,
  LookupEditor,
  StatusesEditor,
} from '@/components/settings/settings-forms'

export const metadata = { title: 'Settings' }

const NAV = [
  ['business', 'Business & rates'],
  ['statuses', 'Vehicle statuses'],
  ['categories', 'Expense categories'],
  ['lists', 'Dropdown lists'],
  ['security', 'Security'],
  ['backup', 'Backup & data'],
] as const

export default async function SettingsPage() {
  const [user, settings, lists] = await Promise.all([requireUser(), getSettings(), getLists()])
  const local = env.authProvider === 'local'
  return (
    <div className="page-in">
      <PageHeader title="Settings" description="Business details, default rates and the lists that feed every dropdown." />
      <div className="grid gap-8 lg:grid-cols-[180px_1fr]">
        <nav className="no-print hidden lg:block" aria-label="Settings sections">
          <ul className="sticky top-20 space-y-0.5 text-sm">
            {NAV.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="block rounded-md px-2.5 py-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 space-y-6">
          <section id="business" className="scroll-mt-20">
            <Panel title="Business & default rates">
              <BusinessSettingsForm settings={settings} />
            </Panel>
          </section>
          <section id="statuses" className="scroll-mt-20">
            <Panel title="Vehicle statuses" description="The order here is the order of the vehicle lifecycle. Reserved and Sold are set by sales.">
              <StatusesEditor statuses={lists.statuses} />
            </Panel>
          </section>
          <section id="categories" className="scroll-mt-20">
            <Panel title="Expense categories" description="Buying price and container freight are deliberately not categories — they come from Purchases and Containers.">
              <CategoriesEditor categories={lists.categories} />
            </Panel>
          </section>
          <section id="lists" className="scroll-mt-20">
            <Panel title="Dropdown lists" description="Hidden values stay on old records but are not offered for new ones.">
              <div className="grid gap-6 md:grid-cols-2">
                <LookupEditor kind="vehicle_source" title="Vehicle sources" items={lists.vehicleSources} />
                <LookupEditor kind="purchase_source" title="Purchase sources" items={lists.purchaseSources} />
                <LookupEditor kind="payment_method" title="Payment methods" items={lists.paymentMethods} />
                <LookupEditor kind="supplier_type" title="Supplier types" items={lists.supplierTypes} />
              </div>
            </Panel>
          </section>
          <section id="security" className="scroll-mt-20">
            <Panel title="Security" description={`Signed in as ${user.email}`}>
              <ChangePasswordForm local={local} />
            </Panel>
          </section>
          <section id="backup" className="scroll-mt-20">
            <Panel title="Backup & data">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2 rounded-lg border p-4">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <Download className="size-4" /> Export everything to Excel
                  </div>
                  <p className="text-xs text-muted-foreground">
                    One workbook with a sheet per module, in the same layout as your old tracker. Keep a dated copy weekly in a separate cloud
                    account.
                  </p>
                  <Button asChild size="sm" variant="outline">
                    {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- file download, not a page */}
                    <a href="/api/export/workbook" download>
                      Download workbook (.xlsx)
                    </a>
                  </Button>
                </div>
                <div className="space-y-2 rounded-lg border p-4">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <Upload className="size-4" /> Import from Excel
                  </div>
                  <p className="text-xs text-muted-foreground">Bring in the original tracker. You see a preview before anything is saved.</p>
                  <Button asChild size="sm" variant="outline">
                    <Link href="/import">Open import</Link>
                  </Button>
                </div>
                <div className="space-y-1.5 rounded-lg border p-4 md:col-span-2">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    {env.databaseUrl ? <Database className="size-4" /> : <HardDrive className="size-4" />} Where your data lives
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {env.databaseUrl
                      ? 'Hosted PostgreSQL database (Supabase). Enable daily backups / point-in-time recovery in the Supabase dashboard.'
                      : 'Embedded database on this computer (.data folder). Back up the whole .data folder, or use the Excel export above. Move to Supabase before going live.'}
                  </p>
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <ShieldCheck className="size-3.5" /> Sign-in: {local ? 'built-in owner account' : 'Supabase Auth'} · Files:{' '}
                    {env.authProvider === 'supabase' && env.supabaseServiceKey ? 'private Supabase Storage bucket' : 'private local folder'}
                  </p>
                </div>
              </div>
            </Panel>
          </section>
        </div>
      </div>
    </div>
  )
}
