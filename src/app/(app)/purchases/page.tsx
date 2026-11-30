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
        description="Agreed buying prices with the actual exchange rate on the purchase date. Money paid is recorded under Payments."
        actions={<OpenFormButton kind="purchase" label="Add purchase" />}
      />
      <PurchasesTable rows={rows} />
    </div>
  )
}
