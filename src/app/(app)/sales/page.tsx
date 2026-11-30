import { listSales } from '@/lib/data'
import { PageHeader } from '@/components/common'
import { OpenFormButton } from '@/components/open-form-button'
import { SalesTable } from '@/components/tables/tables'
import { KpiCard } from '@/components/dashboard/kpi'
import { formatMoney, sumDecimal } from '@/lib/format'

export const metadata = { title: 'Sales' }

export default async function SalesPage() {
  const rows = await listSales()
  const completed = rows.filter(r => r.status === 'completed')
  const reserved = rows.filter(r => r.status === 'reserved')
  return (
    <div className="page-in">
      <PageHeader
        title="Sales"
        description="Reserved and cancelled sales are not counted as sold. When you complete a sale, the car is marked Sold automatically."
        actions={<OpenFormButton kind="sale" label="Record sale" />}
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Completed sales" value={formatMoney(sumDecimal(completed.map(r => r.counted_value_tzs)))} sub={`${completed.length} cars`} />
        <KpiCard label="Received from customers" value={formatMoney(sumDecimal(completed.map(r => r.received_tzs)))} tone="pos" />
        <KpiCard label="Still to pay" value={formatMoney(sumDecimal(completed.map(r => r.balance_tzs)))} tone="neg" />
        <KpiCard label="Reserved" value={reserved.length} sub={`Deposits ${formatMoney(sumDecimal(reserved.map(r => r.received_tzs)))}`} />
      </div>
      <SalesTable rows={rows} />
    </div>
  )
}
