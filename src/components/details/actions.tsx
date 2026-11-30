'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Archive, Ban, CircleCheck, Loader2, Printer, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useConfirm, Money } from '@/components/common'
import {
  archiveContainer,
  archiveRecord,
  archiveSale,
  archiveVehicle,
  setFreightShares,
  setSaleStatus,
  setVehicleStatus,
} from '@/lib/actions/records'
import { formatMoney, toDecimal } from '@/lib/format'
import { STATUS } from '@/lib/constants'
import Decimal from 'decimal.js'

const STATUS_DOT: Record<string, string> = {
  slate: 'bg-slate-500',
  sky: 'bg-sky-500',
  indigo: 'bg-indigo-500',
  violet: 'bg-violet-500',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  zinc: 'bg-zinc-500',
  stone: 'bg-stone-400',
  teal: 'bg-teal-500',
  orange: 'bg-orange-500',
}

export function VehicleStatusSelect({
  id,
  status,
  statuses,
  hasSale,
}: {
  id: string
  status: string
  statuses: { name: string; color: string }[]
  hasSale: boolean
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [value, setValue] = useState(status)
  return (
    <div className="flex items-center gap-2">
      <Select
        value={value}
        disabled={pending}
        onValueChange={v => {
          if ((v === STATUS.sold || v === STATUS.reserved) && !hasSale) {
            toast.info('Record a sale to mark the vehicle Reserved or Sold — it keeps the sale and vehicle in sync.')
            return
          }
          const prev = value
          setValue(v)
          start(async () => {
            const r = await setVehicleStatus(id, v)
            if (!r.ok) {
              setValue(prev)
              toast.error(r.error)
            } else {
              toast.success(`Status changed to ${v}`)
              router.refresh()
            }
          })
        }}
      >
        <SelectTrigger className="w-[190px]" aria-label="Vehicle status">
          {pending ? <Loader2 className="animate-spin" /> : null}
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {statuses.map(s => (
            <SelectItem key={s.name} value={s.name}>
              <span className={`size-2 rounded-full ${STATUS_DOT[s.color] ?? 'bg-slate-500'}`} /> {s.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

type ArchiveKind = 'vehicle' | 'container' | 'sale' | 'purchase' | 'expense' | 'investment' | 'payment' | 'buyer' | 'supplier'

export function ArchiveButton({
  kind,
  id,
  label,
  description,
  redirectTo,
}: {
  kind: ArchiveKind
  id: string
  label: string
  description?: string
  redirectTo?: string
}) {
  const router = useRouter()
  const { confirm, dialog } = useConfirm()
  const fn = () =>
    kind === 'vehicle'
      ? archiveVehicle(id)
      : kind === 'container'
        ? archiveContainer(id)
        : kind === 'sale'
          ? archiveSale(id)
          : archiveRecord(kind, id)
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground hover:text-destructive"
        onClick={() =>
          confirm({
            title: `Archive ${label}?`,
            description: description ?? 'It is hidden from lists and totals. The audit log keeps a full record.',
            destructive: true,
            confirmLabel: 'Archive',
            onConfirm: async () => {
              const r = await fn()
              if (r.ok && redirectTo) router.push(redirectTo)
              return r
            },
          })
        }
      >
        <Archive /> Archive
      </Button>
      {dialog}
    </>
  )
}

export function SaleStatusButtons({ id, status }: { id: string; status: string }) {
  const { confirm, dialog } = useConfirm()
  return (
    <>
      {status === 'reserved' && (
        <Button
          size="sm"
          onClick={() =>
            confirm({
              title: 'Complete this sale?',
              description: 'The vehicle is marked Sold and the sale is counted in sales and profit.',
              confirmLabel: 'Complete sale',
              onConfirm: () => setSaleStatus(id, 'completed'),
            })
          }
        >
          <CircleCheck /> Complete sale
        </Button>
      )}
      {status === 'cancelled' && (
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            confirm({ title: 'Reopen as reserved?', confirmLabel: 'Reopen', onConfirm: () => setSaleStatus(id, 'reserved') })
          }
        >
          Reopen
        </Button>
      )}
      {status !== 'cancelled' && (
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            confirm({
              title: 'Cancel this sale?',
              description:
                'The vehicle returns to its previous status. Payments already received stay on record — record a refund (customer sale, money out) if money is returned.',
              destructive: true,
              confirmLabel: 'Cancel sale',
              onConfirm: () => setSaleStatus(id, 'cancelled'),
            })
          }
        >
          <Ban /> Cancel sale
        </Button>
      )}
      {dialog}
    </>
  )
}

export function PrintButton({ label = 'Print' }: { label?: string }) {
  return (
    <Button size="sm" variant="outline" onClick={() => window.print()}>
      <Printer /> {label}
    </Button>
  )
}

export function FreightSharesEditor({
  containerId,
  freightTzs,
  vehicles,
}: {
  containerId: string
  freightTzs: string | null
  vehicles: { id: string; code: string; make: string; model: string; year: number | null; freight_share_pct: string | null; freight_tzs: string }[]
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [shares, setShares] = useState<Record<string, string>>(() =>
    Object.fromEntries(vehicles.map(v => [v.id, v.freight_share_pct ? toDecimal(v.freight_share_pct)!.toString() : ''])),
  )
  const freight = toDecimal(freightTzs)
  const manual = vehicles.filter(v => shares[v.id]?.trim())
  const manualPct = manual.reduce((a, v) => a.add(toDecimal(shares[v.id]) ?? 0), new Decimal(0))
  const others = vehicles.length - manual.length
  const remainderPct = Decimal.max(0, new Decimal(100).sub(manualPct))
  const preview = (v: (typeof vehicles)[number]) => {
    if (!freight) return null
    const s = toDecimal(shares[v.id])
    if (s && s.gt(0)) return freight.mul(s).div(100)
    if (!others) return new Decimal(0)
    return freight.mul(remainderPct).div(100).div(others)
  }
  const allocated = vehicles.reduce((a, v) => a.add(preview(v) ?? 0), new Decimal(0))
  const unallocated = freight ? freight.sub(allocated) : null
  const dirty = vehicles.some(v => (v.freight_share_pct ? toDecimal(v.freight_share_pct)!.toString() : '') !== (shares[v.id] ?? ''))
  const over = manualPct.gt(100)

  if (!vehicles.length) return <p className="py-6 text-center text-sm text-muted-foreground">No vehicles in this container yet. Edit the container to add them.</p>

  return (
    <div className="space-y-3">
      <div className="scrollbar-thin overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
              <th className="h-8 px-3 text-left font-medium">Vehicle</th>
              <th className="h-8 w-36 px-3 text-right font-medium">Share %</th>
              <th className="h-8 px-3 text-right font-medium">Freight (TZS)</th>
            </tr>
          </thead>
          <tbody>
            {vehicles.map(v => {
              const p = preview(v)
              return (
                <tr key={v.id} className="border-b last:border-0">
                  <td className="px-3 py-2">
                    <a href={`/vehicles/${v.id}`} className="hover:underline">
                      <span className="num font-medium">{v.code}</span>{' '}
                      <span className="text-muted-foreground">
                        {v.make} {v.model} {v.year}
                      </span>
                    </a>
                  </td>
                  <td className="px-3 py-1.5 text-right">
                    <Input
                      inputMode="decimal"
                      value={shares[v.id] ?? ''}
                      placeholder={others ? `${remainderPct.div(Math.max(others, 1)).toDecimalPlaces(2)} (equal)` : 'equal'}
                      onChange={e => setShares(s => ({ ...s, [v.id]: e.target.value.replace(/[^\d.]/g, '') }))}
                      className="num ml-auto h-7 w-28 text-right"
                      aria-label={`Freight share for ${v.code}`}
                    />
                  </td>
                  <td className="num px-3 py-2 text-right">{p ? formatMoney(p.toString()) : '—'}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr className="border-t bg-muted/40 text-sm font-medium">
              <td className="px-3 py-2">Total</td>
              <td className={`num px-3 py-2 text-right ${over ? 'text-negative' : ''}`}>
                {manualPct.toDecimalPlaces(2).toString()}% manual
              </td>
              <td className="num px-3 py-2 text-right">{formatMoney(allocated.toString())}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Leave blank for an equal share of what is left. {unallocated && unallocated.abs().gte(1) ? (
            <span className="text-negative">
              Unallocated: <Money value={unallocated.toString()} />
            </span>
          ) : (
            <span className="text-positive">Freight is fully allocated.</span>
          )}
        </p>
        <Button
          size="sm"
          disabled={!dirty || pending || over}
          onClick={() =>
            start(async () => {
              const r = await setFreightShares(
                containerId,
                vehicles.map(v => ({ id: v.id, pct: shares[v.id]?.trim() || null })),
              )
              if (!r.ok) toast.error(r.error)
              else {
                toast.success('Freight shares saved')
                router.refresh()
              }
            })
          }
        >
          {pending ? <Loader2 className="animate-spin" /> : <Save />} Save shares
        </Button>
      </div>
    </div>
  )
}

export type { ArchiveKind }
