import { listExpenses } from '@/lib/data'
import { PageHeader } from '@/components/common'
import { OpenFormButton } from '@/components/open-form-button'
import { ExpensesTable } from '@/components/tables/tables'
import { KpiCard } from '@/components/dashboard/kpi'
import { formatMoney, sumDecimal } from '@/lib/format'

export const metadata = { title: 'Expenses' }

export default async function ExpensesPage() {
  const rows = await listExpenses()
  const vehicle = rows.filter(r => r.scope === 'vehicle')
  const general = rows.filter(r => r.scope === 'general')
  const unpaid = rows.filter(r => r.payment_status !== 'paid')
  return (
    <div className="page-in">
      <PageHeader
        title="Expenses"
        description="Vehicle costs add to that vehicle's landed cost. General business expenses (rent, salaries…) are kept separate and never allocated to vehicles."
        actions={
          <>
            <OpenFormButton kind="expense" label="General expense" variant="outline" defaults={{ scope: 'general' }} />
            <OpenFormButton kind="expense" label="Vehicle expense" defaults={{ scope: 'vehicle' }} />
          </>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Vehicle expenses" value={formatMoney(sumDecimal(vehicle.map(r => r.amount_tzs)))} sub={`${vehicle.length} entries`} />
        <KpiCard label="General business expenses" value={formatMoney(sumDecimal(general.map(r => r.amount_tzs)))} sub={`${general.length} entries`} />
        <KpiCard label="Unpaid / partly paid" value={formatMoney(sumDecimal(unpaid.map(r => r.balance_tzs)))} sub={`${unpaid.length} entries`} />
        <KpiCard label="All expenses" value={formatMoney(sumDecimal(rows.map(r => r.amount_tzs)))} />
      </div>
      <ExpensesTable rows={rows} />
    </div>
  )
}
