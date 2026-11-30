import { listBuyers } from '@/lib/data'
import { PageHeader } from '@/components/common'
import { OpenFormButton } from '@/components/open-form-button'
import { BuyersTable } from '@/components/tables/tables'

export const metadata = { title: 'Customers' }

export default async function Page() {
  const rows = await listBuyers()
  return (
    <div className="page-in">
      <PageHeader
        title="Customers"
        description="Who bought what, how much they have paid and what they still owe."
        actions={<OpenFormButton kind="buyer" label="Add customer" />}
      />
      <BuyersTable rows={rows} />
    </div>
  )
}
