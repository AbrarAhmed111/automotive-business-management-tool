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
        description="Every actual money movement. Payments settle purchases, freight, expenses and sales — they are never added to cost."
        actions={<OpenFormButton kind="payment" label="Record payment" />}
      />
      <PaymentsTable rows={rows} />
    </div>
  )
}
