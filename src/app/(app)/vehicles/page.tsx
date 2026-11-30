import { listVehicles } from '@/lib/data'
import { PageHeader } from '@/components/common'
import { OpenFormButton } from '@/components/open-form-button'
import { VehiclesTable } from '@/components/tables/tables'

export const metadata = { title: 'Cars' }

export default async function Page() {
  const rows = await listVehicles()
  return (
    <div className="page-in">
      <PageHeader
        title="Cars"
        description="Every car with its total cost (buying + shipping share + other costs) and its profit once sold."
        actions={<OpenFormButton kind="vehicle" label="Add car" />}
      />
      <VehiclesTable rows={rows} />
    </div>
  )
}
