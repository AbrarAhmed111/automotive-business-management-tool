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
        description="Each container's freight is entered once and split across its vehicles — equally, or by the share % you set."
        actions={<OpenFormButton kind="container" label="Add container" />}
      />
      <ContainersTable rows={rows} />
    </div>
  )
}
