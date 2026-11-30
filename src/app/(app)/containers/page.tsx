import { listContainers } from '@/lib/data'
import { PageHeader } from '@/components/common'
import { OpenFormButton } from '@/components/open-form-button'
import { ContainersTable } from '@/components/tables/tables'

export const metadata = { title: 'Containers & shipments' }

export default async function Page() {
  const rows = await listContainers()
  return (
    <div className="page-in">
      <PageHeader
        title="Containers & shipments"
        description="Enter each container's shipping cost once. It is shared between the cars inside, equally or by the % you set."
        actions={<OpenFormButton kind="container" label="Add container" />}
      />
      <ContainersTable rows={rows} />
    </div>
  )
}
