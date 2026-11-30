import { listVehicles } from '@/lib/data'
import { PageHeader } from '@/components/common'
import { OpenFormButton } from '@/components/open-form-button'
import { VehiclesTable } from '@/components/tables/tables'

export const metadata = { title: 'Vehicles' }

export default async function Page() {
  const rows = await listVehicles()
  return (
    <div className="page-in">
      <PageHeader
        title="Vehicles"
        description="Every vehicle with its landed cost (purchase + freight share + expenses) and profit once sold."
        actions={<OpenFormButton kind="vehicle" label="Add vehicle" />}
      />
      <VehiclesTable rows={rows} />
    </div>
  )
}
