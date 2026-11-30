import { auditLogs } from '@/lib/data'
import { PageHeader } from '@/components/common'
import { AuditTable } from '@/components/tables/audit-table'

export const metadata = { title: 'Audit log' }

export default async function AuditLogPage() {
  const rows = await auditLogs(1000)
  return (
    <div className="page-in">
      <PageHeader
        title="Audit log"
        description="Every create, edit, archive and settings change — who did it and what changed. Records cannot be edited or removed from here."
      />
      <AuditTable rows={rows} />
    </div>
  )
}
