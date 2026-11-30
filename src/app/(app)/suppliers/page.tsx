import { listSuppliers } from '@/lib/data'
import { PageHeader } from '@/components/common'
import { OpenFormButton } from '@/components/open-form-button'
import { SuppliersTable } from '@/components/tables/tables'

export const metadata = { title: 'Suppliers' }

export default async function Page() {
  const rows = await listSuppliers()
  return (
    <div className="page-in">
      <PageHeader
        title="Suppliers"
        description="Auctions, exporters, shipping, clearing agents and garages — with what you owe each one."
        actions={<OpenFormButton kind="supplier" label="Add supplier" />}
      />
      <SuppliersTable rows={rows} />
    </div>
  )
}
