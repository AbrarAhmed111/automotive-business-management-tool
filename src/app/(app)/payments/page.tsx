import { listPayments } from '@/lib/data'
import { PageHeader } from '@/components/common'
import { OpenFormButton } from '@/components/open-form-button'
import { PaymentsTable } from '@/components/tables/tables'

export const metadata = { title: 'Payments' }

export default async function Page() {
  const rows = await listPayments()
  return (
    <div className="page-in">
      <PageHeader
        title="Payments"
        description="Every time money is really paid or received. A payment clears what you owe (or what is owed to you). It is not added to cost again."
        actions={<OpenFormButton kind="payment" label="Record payment" />}
      />
      <PaymentsTable rows={rows} />
    </div>
  )
}
