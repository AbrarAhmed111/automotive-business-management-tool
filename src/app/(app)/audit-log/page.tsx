import { auditLogs } from '@/lib/data'
import { PageHeader } from '@/components/common'
import { AuditTable } from '@/components/tables/audit-table'

export const metadata = { title: 'Change history' }

export default async function AuditLogPage() {
  const rows = await auditLogs(1000)
  return (
    <div className="page-in">
      <PageHeader
        title="Change history"
        description="Every change made in the app: who did it and what changed. Nothing here can be edited or deleted."
      />
      <AuditTable rows={rows} />
    </div>
  )
}
