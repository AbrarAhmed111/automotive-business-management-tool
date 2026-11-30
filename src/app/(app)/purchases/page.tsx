import { listPurchases } from '@/lib/data'
import { PageHeader } from '@/components/common'
import { OpenFormButton } from '@/components/open-form-button'
import { PurchasesTable } from '@/components/tables/tables'

export const metadata = { title: 'Purchases' }

export default async function Page() {
  const rows = await listPurchases()
  return (
    <div className="page-in">
      <PageHeader
        title="Purchases"
        description="The price agreed for each car, with the exchange rate on the day you bought it. Record the money you actually paid under Payments."
        actions={<OpenFormButton kind="purchase" label="Add purchase" />}
      />
      <PurchasesTable rows={rows} />
    </div>
  )
}
