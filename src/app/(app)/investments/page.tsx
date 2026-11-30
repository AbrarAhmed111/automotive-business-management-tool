import { jpyLedger, listInvestments } from '@/lib/data'
import { PageHeader } from '@/components/common'
import { OpenFormButton } from '@/components/open-form-button'
import { InvestmentsTable, JpyLedgerTable } from '@/components/tables/tables'
import { KpiCard } from '@/components/dashboard/kpi'
import { formatMoney, sumDecimal, toDecimal } from '@/lib/format'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Coins } from 'lucide-react'

export const metadata = { title: 'Investment & JPY' }

export default async function InvestmentsPage() {
  const [rows, ledger] = await Promise.all([listInvestments(), jpyLedger()])
  const netJpy = sumDecimal(rows.map(r => r.net_jpy))
  const spent = sumDecimal(ledger.map(r => r.jpy_out))
  const remaining = toDecimal(netJpy)!.sub(toDecimal(spent)!).toString()
  return (
    <div className="page-in">
      <PageHeader
        title="Investment & currency exchange"
        description="Capital sent from Pakistan (PKR) and converted to JPY. This is capital movement — it never appears in vehicle costs."
        actions={<OpenFormButton kind="investment" label="Record investment" />}
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <KpiCard label="Total sent" value={formatMoney(sumDecimal(rows.map(r => r.amount_pkr)), 'PKR')} sub={`${rows.length} transfers`} />
        <KpiCard label="Net PKR converted" value={formatMoney(sumDecimal(rows.map(r => r.net_pkr)), 'PKR')} />
        <KpiCard label="Net JPY available" value={formatMoney(netJpy, 'JPY')} />
        <KpiCard label="JPY spent" value={formatMoney(spent, 'JPY')} sub="Money-out payments in JPY" />
        <KpiCard
          label="Remaining JPY"
          value={formatMoney(remaining, 'JPY')}
          tone={Number(remaining) < 0 ? 'neg' : 'pos'}
          icon={Coins}
          className="col-span-2 lg:col-span-1"
        />
      </div>
      <Tabs defaultValue="transfers">
        <TabsList className="mb-3">
          <TabsTrigger value="transfers">Transfers</TabsTrigger>
          <TabsTrigger value="ledger">JPY wallet ledger</TabsTrigger>
        </TabsList>
        <TabsContent value="transfers">
          <InvestmentsTable rows={rows} />
        </TabsContent>
        <TabsContent value="ledger">
          <JpyLedgerTable rows={ledger} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
