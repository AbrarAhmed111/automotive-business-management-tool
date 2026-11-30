'use client'
/* eslint-disable @typescript-eslint/no-explicit-any */

import Link from 'next/link'
import type { ColumnDef } from '@tanstack/react-table'
import {
  Archive,
  BadgeDollarSign,
  CarFront,
  Container as ContainerIcon,
  ExternalLink,
  Pencil,
  Receipt,
  ShoppingCart,
  Wallet,
  Users,
  Truck,
  ArrowLeftRight,
  Ban,
  CircleCheck,
} from 'lucide-react'
import { DataTable } from '@/components/data-table/data-table'
import {
  DirectionBadge,
  EmptyState,
  Money,
  MoneyPair,
  PaymentBadge,
  Pill,
  RowActions,
  SaleStatusBadge,
  StatusBadge,
  useConfirm,
} from '@/components/common'
import { useForms } from '@/components/forms/form-host'
import { OpenFormButton } from '@/components/open-form-button'
import { formatDate, formatMoney, formatNumber, formatPct, formatRate, sumDecimal, toDecimal } from '@/lib/format'
import { paymentTypeLabel, PAYMENT_STATUS_LABEL } from '@/lib/constants'
import { archiveContainer, archiveRecord, archiveSale, archiveVehicle, setSaleStatus } from '@/lib/actions/records'
import { cn } from '@/lib/utils'

type R = Record<string, any>

const total = (key: string, currency = 'TZS', tone?: 'auto') =>
  function Total(rows: R[]) {
    return <Money value={sumDecimal(rows.map(r => r[key]))} currency={currency} tone={tone} className="font-semibold" />
  }

const dateCol = (key: string, header = 'Date'): ColumnDef<R> => ({
  accessorKey: key,
  header,
  cell: ({ getValue }) => <span className="num text-muted-foreground">{formatDate(getValue() as string)}</span>,
  meta: { label: header, value: r => r[key] ?? '' },
})
const sortNum = (key: string) => (a: any, b: any) => (Number(a.original[key] ?? 0) - Number(b.original[key] ?? 0))

const codeCell = (href?: (r: R) => string) =>
  function CodeCell({ row }: { row: { original: R } }) {
    return href ? (
      <Link href={href(row.original)} className="num font-medium hover:underline">
        {row.original.code}
      </Link>
    ) : (
      <span className="num font-medium">{row.original.code}</span>
    )
  }

// ---------------------------------------------------------------------------
// Vehicles
// ---------------------------------------------------------------------------
export function VehiclesTable({ rows }: { rows: R[] }) {
  const { open } = useForms()
  const { confirm, dialog } = useConfirm()
  const columns: ColumnDef<R>[] = [
    {
      id: 'photo',
      header: '',
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) =>
        row.original.photo_id ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/api/documents/${row.original.photo_id}`}
            alt=""
            loading="lazy"
            className="size-9 rounded-md object-cover ring-1 ring-border"
          />
        ) : (
          <span className="grid size-9 place-items-center rounded-md bg-muted text-muted-foreground">
            <CarFront className="size-4" />
          </span>
        ),
      meta: { className: 'w-12 pr-0' },
    },
    { accessorKey: 'code', header: 'ID', cell: codeCell(r => `/vehicles/${r.id}`), meta: { label: 'Vehicle ID' } },
    {
      id: 'vehicle',
      accessorFn: r => `${r.make} ${r.model}`,
      header: 'Vehicle',
      cell: ({ row: { original: r } }) => (
        <div className="min-w-0 leading-tight">
          <div className="font-medium">
            {r.make} {r.model} <span className="text-muted-foreground">{r.year}</span>
          </div>
          <div className="num truncate text-xs text-muted-foreground">{r.chassis_number ?? '—'}</div>
        </div>
      ),
      meta: { label: 'Vehicle', value: r => `${r.make} ${r.model} ${r.year ?? ''} ${r.chassis_number ?? ''} ${r.registration_number ?? ''} ${r.color ?? ''}` },
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row: { original: r } }) => <StatusBadge status={r.status} color={r.status_color} />,
      meta: { label: 'Status' },
    },
    { accessorKey: 'source', header: 'Source', meta: { label: 'Source' } },
    {
      accessorKey: 'container_code',
      header: 'Container',
      cell: ({ row: { original: r } }) =>
        r.container_code ? (
          <Link href={`/containers/${r.container_id}`} className="num hover:underline">
            {r.container_code}
          </Link>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
      meta: { label: 'Container' },
    },
    dateCol('purchase_date', 'Purchased'),
    {
      accessorKey: 'purchase_tzs',
      header: 'Purchase',
      cell: ({ row: { original: r } }) =>
        r.purchase_missing_rate ? (
          <span className="text-xs text-negative">rate missing</span>
        ) : r.purchase_count ? (
          <Money value={r.purchase_tzs} />
        ) : (
          <span className="text-xs text-muted-foreground">not recorded</span>
        ),
      sortingFn: sortNum('purchase_tzs'),
      meta: { align: 'right', label: 'Purchase (TZS)', value: r => r.purchase_tzs, total: total('purchase_tzs') },
    },
    {
      accessorKey: 'freight_tzs',
      header: 'Freight',
      cell: ({ getValue }) => <Money value={getValue() as string} />,
      sortingFn: sortNum('freight_tzs'),
      meta: { align: 'right', label: 'Freight (TZS)', value: r => r.freight_tzs, total: total('freight_tzs') },
    },
    {
      accessorKey: 'expenses_tzs',
      header: 'Expenses',
      cell: ({ getValue }) => <Money value={getValue() as string} />,
      sortingFn: sortNum('expenses_tzs'),
      meta: { align: 'right', label: 'Expenses (TZS)', value: r => r.expenses_tzs, total: total('expenses_tzs') },
    },
    {
      accessorKey: 'landed_cost_tzs',
      header: 'Landed cost',
      cell: ({ getValue }) => <Money value={getValue() as string} className="font-medium" />,
      sortingFn: sortNum('landed_cost_tzs'),
      meta: { align: 'right', label: 'Landed cost (TZS)', value: r => r.landed_cost_tzs, total: total('landed_cost_tzs') },
    },
    {
      accessorKey: 'sale_value_tzs',
      header: 'Sale value',
      cell: ({ row: { original: r } }) =>
        Number(r.sale_value_tzs) > 0 ? (
          <Money value={r.sale_value_tzs} />
        ) : r.sale_status === 'reserved' ? (
          <Pill color="amber">Reserved</Pill>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
      sortingFn: sortNum('sale_value_tzs'),
      meta: { align: 'right', label: 'Sale value (TZS)', value: r => r.sale_value_tzs, total: total('sale_value_tzs') },
    },
    {
      accessorKey: 'profit_tzs',
      header: 'Profit / loss',
      cell: ({ row: { original: r } }) =>
        r.profit_tzs !== null ? (
          <div className="leading-tight">
            <Money value={r.profit_tzs} tone="auto" className="font-medium" />
            <div className="num text-[11px] text-muted-foreground">{formatPct(r.margin_pct)}</div>
          </div>
        ) : r.expected_profit_tzs !== null ? (
          <span className="num text-xs text-muted-foreground" title="Estimate from expected selling price">
            est. {formatMoney(r.expected_profit_tzs)}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
      sortingFn: sortNum('profit_tzs'),
      meta: { align: 'right', label: 'Profit / loss (TZS)', value: r => r.profit_tzs ?? '', total: total('profit_tzs', 'TZS', 'auto') },
    },
    {
      accessorKey: 'days_held',
      header: 'Days',
      cell: ({ row: { original: r } }) => (
        <span className="num text-muted-foreground">{Number(r.sale_value_tzs) > 0 ? '—' : r.days_held}</span>
      ),
      meta: { align: 'right', label: 'Days held' },
    },
    {
      id: 'actions',
      enableHiding: false,
      enableSorting: false,
      cell: ({ row: { original: r } }) => (
        <RowActions
          actions={[
            { label: 'Open', icon: ExternalLink, href: `/vehicles/${r.id}` },
            { label: 'Edit', icon: Pencil, onSelect: () => open('vehicle', { record: r }) },
            { separator: true },
            { label: 'Add purchase', icon: ShoppingCart, onSelect: () => open('purchase', { defaults: { vehicle_id: r.id } }) },
            { label: 'Add expense', icon: Receipt, onSelect: () => open('expense', { defaults: { vehicle_id: r.id, scope: 'vehicle' } }) },
            ...(!r.sale_id
              ? [{ label: 'Record sale', icon: BadgeDollarSign, onSelect: () => open('sale', { defaults: { vehicle_id: r.id, price: r.expected_price_tzs ? toDecimal(r.expected_price_tzs)!.toString() : '' } }) }]
              : [{ label: 'Open sale', icon: BadgeDollarSign, href: `/sales/${r.sale_id}` }]),
            { separator: true },
            {
              label: 'Archive',
              icon: Archive,
              destructive: true,
              onSelect: () =>
                confirm({
                  title: `Archive ${r.code}?`,
                  description: (
                    <>
                      {r.make} {r.model} and its purchases, expenses and sales will be hidden from lists and totals. The audit log keeps
                      a full record.
                    </>
                  ),
                  confirmLabel: 'Archive vehicle',
                  destructive: true,
                  onConfirm: () => archiveVehicle(r.id),
                }),
            },
          ]}
        />
      ),
      meta: { className: 'w-10 text-right' },
    },
  ]
  return (
    <>
      <DataTable
        data={rows}
        columns={columns}
        searchPlaceholder="Search ID, make, model, chassis, reg. no…"
        filters={[
          { column: 'status', title: 'Status' },
          { column: 'source', title: 'Source' },
          { column: 'container_code', title: 'Container' },
        ]}
        exportName="vehicles"
        rowHref={r => `/vehicles/${r.id}`}
        initialHidden={{ source: false, freight_tzs: false, expenses_tzs: false, days_held: false }}
        empty={
          <EmptyState
            icon={CarFront}
            title="No vehicles yet"
            description="Add your first vehicle, or import the Excel workbook to bring everything in at once."
            action={<OpenFormButton kind="vehicle" label="Add vehicle" />}
          />
        }
      />
      {dialog}
    </>
  )
}

// ---------------------------------------------------------------------------
// Containers
// ---------------------------------------------------------------------------
export function ContainersTable({ rows }: { rows: R[] }) {
  const { open } = useForms()
  const { confirm, dialog } = useConfirm()
  const columns: ColumnDef<R>[] = [
    { accessorKey: 'code', header: 'Container', cell: codeCell(r => `/containers/${r.id}`), meta: { label: 'Container ID' } },
    dateCol('shipment_date', 'Shipped'),
    {
      id: 'company',
      accessorFn: r => r.supplier_name ?? r.shipping_company ?? '',
      header: 'Shipping company',
      meta: { label: 'Shipping company', value: r => `${r.supplier_name ?? ''} ${r.shipping_company ?? ''} ${r.bl_number ?? ''} ${r.container_ref ?? ''}` },
    },
    { accessorKey: 'bl_number', header: 'BL no.', cell: ({ getValue }) => <span className="num">{(getValue() as string) ?? '—'}</span>, meta: { label: 'BL number' } },
    {
      accessorKey: 'vehicle_count',
      header: 'Vehicles',
      cell: ({ row: { original: r } }) => (
        <span className="num" title={(r.vehicle_codes ?? []).join(', ')}>
          {r.vehicle_count}
        </span>
      ),
      meta: { align: 'right', label: 'Vehicles' },
    },
    {
      id: 'freight',
      accessorFn: r => Number(r.freight_tzs ?? 0),
      header: 'Freight',
      cell: ({ row: { original: r } }) =>
        r.freight_amount ? <MoneyPair amount={r.freight_amount} currency={r.freight_currency ?? 'TZS'} tzs={r.freight_tzs} rate={r.rate} /> : <span className="text-muted-foreground">—</span>,
      meta: { align: 'right', label: 'Freight (TZS)', value: r => r.freight_tzs, total: total('freight_tzs') },
    },
    {
      accessorKey: 'unallocated_tzs',
      header: 'Unallocated',
      cell: ({ row: { original: r } }) =>
        Math.abs(Number(r.unallocated_tzs ?? 0)) >= 1 && r.vehicle_count > 0 ? (
          <Money value={r.unallocated_tzs} tone="neg" />
        ) : (
          <span className="text-muted-foreground">0</span>
        ),
      sortingFn: sortNum('unallocated_tzs'),
      meta: { align: 'right', label: 'Unallocated (TZS)', value: r => r.unallocated_tzs },
    },
    {
      accessorKey: 'payment_status',
      header: 'Paid',
      cell: ({ getValue }) => <PaymentBadge status={getValue() as string} />,
      meta: { label: 'Payment status', value: r => PAYMENT_STATUS_LABEL[r.payment_status] },
    },
    {
      accessorKey: 'balance_tzs',
      header: 'Balance due',
      cell: ({ getValue }) => <Money value={getValue() as string} />,
      sortingFn: sortNum('balance_tzs'),
      meta: { align: 'right', label: 'Balance due (TZS)', value: r => r.balance_tzs, total: total('balance_tzs') },
    },
    {
      id: 'actions',
      enableHiding: false,
      cell: ({ row: { original: r } }) => (
        <RowActions
          actions={[
            { label: 'Open', icon: ExternalLink, href: `/containers/${r.id}` },
            { label: 'Edit', icon: Pencil, onSelect: () => open('container', { record: r }) },
            {
              label: 'Pay freight',
              icon: Wallet,
              onSelect: () => open('payment', { defaults: { payment_type: 'container_freight', direction: 'out', related_id: r.id, currency: r.freight_currency ?? 'TZS' } }),
            },
            { separator: true },
            {
              label: 'Archive',
              icon: Archive,
              destructive: true,
              onSelect: () =>
                confirm({
                  title: `Archive ${r.code}?`,
                  description: 'Vehicles in this container are unlinked and its freight is removed from their landed cost.',
                  confirmLabel: 'Archive container',
                  destructive: true,
                  onConfirm: () => archiveContainer(r.id),
                }),
            },
          ]}
        />
      ),
      meta: { className: 'w-10 text-right' },
    },
  ]
  return (
    <>
      <DataTable
        data={rows}
        columns={columns}
        searchPlaceholder="Search container, BL, company…"
        filters={[{ column: 'payment_status', title: 'Paid', options: Object.entries(PAYMENT_STATUS_LABEL).map(([value, label]) => ({ value, label })) }]}
        exportName="containers"
        rowHref={r => `/containers/${r.id}`}
        empty={
          <EmptyState
            icon={ContainerIcon}
            title="No containers yet"
            description="Record each container's total freight once. It is split across its vehicles automatically."
            action={<OpenFormButton kind="container" label="Add container" />}
          />
        }
      />
      {dialog}
    </>
  )
}

// ---------------------------------------------------------------------------
// Purchases
// ---------------------------------------------------------------------------
export function PurchasesTable({ rows }: { rows: R[] }) {
  const { open } = useForms()
  const { confirm, dialog } = useConfirm()
  const columns: ColumnDef<R>[] = [
    { accessorKey: 'code', header: 'Purchase', cell: codeCell(), meta: { label: 'Purchase ID' } },
    dateCol('purchase_date'),
    {
      id: 'vehicle',
      accessorFn: r => r.vehicle_code,
      header: 'Vehicle',
      cell: ({ row: { original: r } }) => (
        <Link href={`/vehicles/${r.vehicle_id}`} className="leading-tight hover:underline">
          <span className="num font-medium">{r.vehicle_code}</span> <span className="text-muted-foreground">{r.vehicle_name} {r.vehicle_year}</span>
        </Link>
      ),
      meta: { label: 'Vehicle', value: r => `${r.vehicle_code} ${r.vehicle_name} ${r.vehicle_year ?? ''} ${r.chassis_number ?? ''}` },
    },
    {
      id: 'seller',
      accessorFn: r => r.supplier_name ?? r.seller_text ?? '',
      header: 'Auction / seller',
      meta: { label: 'Auction / seller', value: r => `${r.supplier_name ?? ''} ${r.seller_text ?? ''}` },
    },
    { accessorKey: 'currency', header: 'Cur.', meta: { label: 'Currency' } },
    {
      accessorKey: 'amount',
      header: 'Price',
      cell: ({ row: { original: r } }) => <span className="num">{formatMoney(r.amount, r.currency)}</span>,
      sortingFn: sortNum('amount'),
      meta: { align: 'right', label: 'Buying price (original)', value: r => r.amount },
    },
    {
      accessorKey: 'rate',
      header: 'Rate',
      cell: ({ row: { original: r } }) =>
        r.currency === 'TZS' ? <span className="text-muted-foreground">—</span> : r.rate ? <span className="num text-muted-foreground">{formatRate(r.rate)}</span> : <Pill color="rose">Missing</Pill>,
      meta: { align: 'right', label: 'Rate (TZS per unit)', value: r => r.rate ?? '' },
    },
    {
      accessorKey: 'amount_tzs',
      header: 'Price (TZS)',
      cell: ({ getValue }) => <Money value={getValue() as string} className="font-medium" />,
      sortingFn: sortNum('amount_tzs'),
      meta: { align: 'right', label: 'Buying price (TZS)', value: r => r.amount_tzs, total: total('amount_tzs') },
    },
    {
      accessorKey: 'payment_status',
      header: 'Paid',
      cell: ({ getValue }) => <PaymentBadge status={getValue() as string} />,
      meta: { label: 'Payment status', value: r => PAYMENT_STATUS_LABEL[r.payment_status] },
    },
    {
      accessorKey: 'balance_tzs',
      header: 'Balance',
      cell: ({ getValue }) => <Money value={getValue() as string} muted={Number(getValue()) === 0} />,
      sortingFn: sortNum('balance_tzs'),
      meta: { align: 'right', label: 'Balance (TZS)', value: r => r.balance_tzs, total: total('balance_tzs') },
    },
    {
      id: 'actions',
      enableHiding: false,
      cell: ({ row: { original: r } }) => (
        <RowActions
          actions={[
            { label: 'Edit', icon: Pencil, onSelect: () => open('purchase', { record: r }) },
            {
              label: 'Record payment',
              icon: Wallet,
              onSelect: () => open('payment', { defaults: { payment_type: 'vehicle_purchase', direction: 'out', related_id: r.id, currency: r.currency, rate: r.rate ? toDecimal(r.rate)!.toString() : '' } }),
            },
            { label: 'Open vehicle', icon: CarFront, href: `/vehicles/${r.vehicle_id}` },
            { separator: true },
            {
              label: 'Archive',
              icon: Archive,
              destructive: true,
              onSelect: () =>
                confirm({
                  title: `Archive ${r.code}?`,
                  description: 'The purchase is removed from the vehicle cost. The audit log keeps a record.',
                  destructive: true,
                  confirmLabel: 'Archive',
                  onConfirm: () => archiveRecord('purchase', r.id),
                }),
            },
          ]}
        />
      ),
      meta: { className: 'w-10 text-right' },
    },
  ]
  return (
    <>
      <DataTable
        data={rows}
        columns={columns}
        searchPlaceholder="Search purchase, vehicle, chassis, seller…"
        filters={[
          { column: 'currency', title: 'Currency' },
          { column: 'payment_status', title: 'Paid', options: ['paid', 'partial', 'unpaid'].map(v => ({ value: v, label: PAYMENT_STATUS_LABEL[v] })) },
        ]}
        exportName="purchases"
        onRowClick={r => open('purchase', { record: r })}
        empty={<EmptyState icon={ShoppingCart} title="No purchases yet" description="Record the agreed buying price for each vehicle." action={<OpenFormButton kind="purchase" label="Add purchase" />} />}
      />
      {dialog}
    </>
  )
}

// ---------------------------------------------------------------------------
// Expenses
// ---------------------------------------------------------------------------
export function ExpensesTable({ rows }: { rows: R[] }) {
  const { open } = useForms()
  const { confirm, dialog } = useConfirm()
  const columns: ColumnDef<R>[] = [
    { accessorKey: 'code', header: 'Expense', cell: codeCell(), meta: { label: 'Expense ID' } },
    dateCol('expense_date'),
    {
      accessorKey: 'scope',
      header: 'Type',
      cell: ({ getValue }) => (getValue() === 'vehicle' ? <Pill color="indigo">Vehicle</Pill> : <Pill color="stone">General</Pill>),
      meta: { label: 'Scope', value: r => (r.scope === 'vehicle' ? 'Vehicle-specific' : 'General business') },
    },
    { accessorKey: 'category_name', header: 'Category', meta: { label: 'Category' } },
    {
      id: 'vehicle',
      accessorFn: r => r.vehicle_code ?? '',
      header: 'Vehicle',
      cell: ({ row: { original: r } }) =>
        r.vehicle_id ? (
          <Link href={`/vehicles/${r.vehicle_id}`} className="hover:underline">
            <span className="num font-medium">{r.vehicle_code}</span> <span className="text-muted-foreground">{r.vehicle_name}</span>
          </Link>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
      meta: { label: 'Vehicle', value: r => `${r.vehicle_code ?? ''} ${r.vehicle_name ?? ''}` },
    },
    {
      accessorKey: 'description',
      header: 'Description',
      cell: ({ getValue }) => <span className="block max-w-[260px] truncate">{(getValue() as string) ?? '—'}</span>,
      meta: { label: 'Description', value: r => `${r.description ?? ''} ${r.payee ?? ''} ${r.supplier_name ?? ''}` },
    },
    {
      accessorKey: 'amount',
      header: 'Amount',
      cell: ({ row: { original: r } }) => <MoneyPair amount={r.amount} currency={r.currency} tzs={r.amount_tzs} />,
      sortingFn: sortNum('amount_tzs'),
      meta: { align: 'right', label: 'Amount (original)', value: r => r.amount },
    },
    { accessorKey: 'currency', header: 'Cur.', meta: { label: 'Currency' } },
    {
      accessorKey: 'amount_tzs',
      header: 'TZS',
      cell: ({ getValue }) => <Money value={getValue() as string} className="font-medium" />,
      sortingFn: sortNum('amount_tzs'),
      meta: { align: 'right', label: 'Amount (TZS)', value: r => r.amount_tzs, total: total('amount_tzs') },
    },
    {
      id: 'paid_to',
      accessorFn: r => r.supplier_name ?? r.payee ?? '',
      header: 'Paid to',
      meta: { label: 'Paid to' },
    },
    {
      accessorKey: 'payment_status',
      header: 'Paid',
      cell: ({ getValue }) => <PaymentBadge status={getValue() as string} />,
      meta: { label: 'Payment status', value: r => PAYMENT_STATUS_LABEL[r.payment_status] },
    },
    {
      id: 'actions',
      enableHiding: false,
      cell: ({ row: { original: r } }) => (
        <RowActions
          actions={[
            { label: 'Edit', icon: Pencil, onSelect: () => open('expense', { record: r }) },
            {
              label: 'Record payment',
              icon: Wallet,
              onSelect: () =>
                open('payment', {
                  defaults: { payment_type: r.vehicle_id ? 'vehicle_expense' : 'general_expense', direction: 'out', related_id: r.id, currency: r.currency, rate: r.rate ? toDecimal(r.rate)!.toString() : '' },
                }),
            },
            { separator: true },
            {
              label: 'Archive',
              icon: Archive,
              destructive: true,
              onSelect: () =>
                confirm({ title: `Archive ${r.code}?`, destructive: true, confirmLabel: 'Archive', onConfirm: () => archiveRecord('expense', r.id) }),
            },
          ]}
        />
      ),
      meta: { className: 'w-10 text-right' },
    },
  ]
  return (
    <>
      <DataTable
        data={rows}
        columns={columns}
        searchPlaceholder="Search expense, vehicle, description, payee…"
        filters={[
          { column: 'scope', title: 'Type', options: [{ value: 'vehicle', label: 'Vehicle cost' }, { value: 'general', label: 'General business' }] },
          { column: 'category_name', title: 'Category' },
          { column: 'currency', title: 'Currency' },
          { column: 'payment_status', title: 'Paid', options: ['paid', 'partial', 'unpaid'].map(v => ({ value: v, label: PAYMENT_STATUS_LABEL[v] })) },
        ]}
        initialHidden={{ currency: false }}
        exportName="expenses"
        onRowClick={r => open('expense', { record: r })}
        empty={<EmptyState icon={Receipt} title="No expenses yet" description="Record vehicle costs (RIKSO, port, customs…) and general overheads separately." action={<OpenFormButton kind="expense" label="Add expense" />} />}
      />
      {dialog}
    </>
  )
}

// ---------------------------------------------------------------------------
// Investments & JPY ledger
// ---------------------------------------------------------------------------
export function InvestmentsTable({ rows }: { rows: R[] }) {
  const { open } = useForms()
  const { confirm, dialog } = useConfirm()
  const columns: ColumnDef<R>[] = [
    { accessorKey: 'code', header: 'Ref', cell: codeCell(), meta: { label: 'Reference' } },
    dateCol('txn_date'),
    { accessorKey: 'transfer_ref', header: 'Transfer ref.', meta: { label: 'Transfer ref.' } },
    { accessorKey: 'exchange_company', header: 'Exchange / bank', meta: { label: 'Exchange company' } },
    {
      accessorKey: 'amount_pkr',
      header: 'Sent (PKR)',
      cell: ({ getValue }) => <Money value={getValue() as string} currency="PKR" />,
      sortingFn: sortNum('amount_pkr'),
      meta: { align: 'right', label: 'Amount sent (PKR)', value: r => r.amount_pkr, total: total('amount_pkr', 'PKR') },
    },
    {
      accessorKey: 'bank_charges_pkr',
      header: 'Bank fee',
      cell: ({ getValue }) => <Money value={getValue() as string} currency="PKR" muted />,
      meta: { align: 'right', label: 'Bank charges (PKR)', value: r => r.bank_charges_pkr, total: total('bank_charges_pkr', 'PKR') },
    },
    {
      accessorKey: 'rate_jpy_per_pkr',
      header: 'JPY/PKR',
      cell: ({ getValue }) => (getValue() ? <span className="num">{formatRate(getValue() as string)}</span> : <Pill color="rose">Missing</Pill>),
      meta: { align: 'right', label: 'Rate (JPY per PKR)', value: r => r.rate_jpy_per_pkr ?? '' },
    },
    {
      accessorKey: 'jpy_received',
      header: 'JPY received',
      cell: ({ getValue }) => <Money value={getValue() as string} currency="JPY" />,
      sortingFn: sortNum('jpy_received'),
      meta: { align: 'right', label: 'JPY received', value: r => r.jpy_received, total: total('jpy_received', 'JPY') },
    },
    {
      accessorKey: 'conversion_charges_jpy',
      header: 'Conv. fee',
      cell: ({ getValue }) => <Money value={getValue() as string} currency="JPY" muted />,
      meta: { align: 'right', label: 'Conversion charges (JPY)', value: r => r.conversion_charges_jpy, total: total('conversion_charges_jpy', 'JPY') },
    },
    {
      accessorKey: 'net_jpy',
      header: 'Net JPY',
      cell: ({ getValue }) => <Money value={getValue() as string} currency="JPY" className="font-medium" />,
      sortingFn: sortNum('net_jpy'),
      meta: { align: 'right', label: 'Net JPY available', value: r => r.net_jpy, total: total('net_jpy', 'JPY') },
    },
    {
      accessorKey: 'fees_pkr_equiv',
      header: 'Fees (PKR eq.)',
      cell: ({ getValue }) => <Money value={getValue() as string} currency="PKR" muted />,
      meta: { align: 'right', label: 'Total fees (PKR equiv.)', value: r => r.fees_pkr_equiv, total: total('fees_pkr_equiv', 'PKR') },
    },
    {
      id: 'actions',
      enableHiding: false,
      cell: ({ row: { original: r } }) => (
        <RowActions
          actions={[
            { label: 'Edit', icon: Pencil, onSelect: () => open('investment', { record: r }) },
            { separator: true },
            {
              label: 'Archive',
              icon: Archive,
              destructive: true,
              onSelect: () => confirm({ title: `Archive ${r.code}?`, destructive: true, confirmLabel: 'Archive', onConfirm: () => archiveRecord('investment', r.id) }),
            },
          ]}
        />
      ),
      meta: { className: 'w-10 text-right' },
    },
  ]
  return (
    <>
      <DataTable
        data={rows}
        columns={columns}
        searchPlaceholder="Search reference, exchange company…"
        exportName="investments"
        initialHidden={{ transfer_ref: false, fees_pkr_equiv: false }}
        onRowClick={r => open('investment', { record: r })}
        empty={<EmptyState icon={ArrowLeftRight} title="No investments recorded" description="Record each PKR transfer and the actual JPY received." action={<OpenFormButton kind="investment" label="Add investment" />} />}
      />
      {dialog}
    </>
  )
}

export function JpyLedgerTable({ rows }: { rows: R[] }) {
  const columns: ColumnDef<R>[] = [
    dateCol('entry_date'),
    { accessorKey: 'code', header: 'Ref', cell: codeCell(), meta: { label: 'Reference' } },
    {
      accessorKey: 'kind',
      header: 'Type',
      cell: ({ getValue }) => (getValue() === 'investment' ? <Pill color="emerald">Conversion in</Pill> : <Pill color="rose">Payment out</Pill>),
      meta: { label: 'Type' },
    },
    { accessorKey: 'description', header: 'Description', cell: ({ getValue }) => <span className="capitalize">{getValue() as string}</span>, meta: { label: 'Description' } },
    {
      accessorKey: 'jpy_in',
      header: 'In',
      cell: ({ getValue }) => (Number(getValue()) ? <Money value={getValue() as string} currency="JPY" tone="pos" /> : null),
      meta: { align: 'right', label: 'JPY in', value: r => r.jpy_in, total: total('jpy_in', 'JPY') },
    },
    {
      accessorKey: 'jpy_out',
      header: 'Out',
      cell: ({ getValue }) => (Number(getValue()) ? <Money value={getValue() as string} currency="JPY" tone="neg" /> : null),
      meta: { align: 'right', label: 'JPY out', value: r => r.jpy_out, total: total('jpy_out', 'JPY') },
    },
    {
      accessorKey: 'balance_jpy',
      header: 'Balance',
      cell: ({ getValue }) => <Money value={getValue() as string} currency="JPY" className="font-medium" tone={Number(getValue()) < 0 ? 'neg' : undefined} />,
      meta: { align: 'right', label: 'Running balance (JPY)', value: r => r.balance_jpy },
    },
  ]
  return (
    <DataTable
      data={rows}
      columns={columns}
      exportName="jpy-ledger"
      searchPlaceholder="Search ledger…"
      dense
      empty={<EmptyState icon={ArrowLeftRight} title="The JPY wallet is empty" description="Investments add JPY; money-out payments in JPY spend it." />}
    />
  )
}

// ---------------------------------------------------------------------------
// Sales
// ---------------------------------------------------------------------------
export function SalesTable({ rows }: { rows: R[] }) {
  const { open } = useForms()
  const { confirm, dialog } = useConfirm()
  const columns: ColumnDef<R>[] = [
    { accessorKey: 'code', header: 'Sale', cell: codeCell(r => `/sales/${r.id}`), meta: { label: 'Sale ID' } },
    dateCol('sale_date'),
    {
      id: 'vehicle',
      accessorFn: r => r.vehicle_code,
      header: 'Vehicle',
      cell: ({ row: { original: r } }) => (
        <span>
          <span className="num font-medium">{r.vehicle_code}</span> <span className="text-muted-foreground">{r.vehicle_name} {r.vehicle_year}</span>
        </span>
      ),
      meta: { label: 'Vehicle', value: r => `${r.vehicle_code} ${r.vehicle_name} ${r.vehicle_year ?? ''}` },
    },
    {
      id: 'buyer',
      accessorFn: r => r.buyer_name ?? '',
      header: 'Buyer',
      cell: ({ row: { original: r } }) => (
        <div className="leading-tight">
          <div>{r.buyer_name ?? '—'}</div>
          {r.buyer_phone && <div className="num text-xs text-muted-foreground">{r.buyer_phone}</div>}
        </div>
      ),
      meta: { label: 'Buyer', value: r => `${r.buyer_name ?? ''} ${r.buyer_phone ?? ''}` },
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ getValue }) => <SaleStatusBadge status={getValue() as string} />,
      meta: { label: 'Sale status' },
    },
    {
      accessorKey: 'net_price_tzs',
      header: 'Price',
      cell: ({ getValue }) => <Money value={getValue() as string} />,
      sortingFn: sortNum('net_price_tzs'),
      meta: { align: 'right', label: 'Net price (TZS)', value: r => r.net_price_tzs },
    },
    {
      accessorKey: 'counted_value_tzs',
      header: 'Counted',
      cell: ({ getValue }) => <Money value={getValue() as string} className="font-medium" />,
      sortingFn: sortNum('counted_value_tzs'),
      meta: { align: 'right', label: 'Counted sale value (TZS)', value: r => r.counted_value_tzs, total: total('counted_value_tzs') },
    },
    {
      accessorKey: 'received_tzs',
      header: 'Received',
      cell: ({ getValue }) => <Money value={getValue() as string} tone="pos" />,
      sortingFn: sortNum('received_tzs'),
      meta: { align: 'right', label: 'Received (TZS)', value: r => r.received_tzs, total: total('received_tzs') },
    },
    {
      accessorKey: 'balance_tzs',
      header: 'Balance due',
      cell: ({ getValue }) => <Money value={getValue() as string} tone={Number(getValue()) > 0.5 ? 'neg' : undefined} muted={Number(getValue()) <= 0.5} />,
      sortingFn: sortNum('balance_tzs'),
      meta: { align: 'right', label: 'Balance due (TZS)', value: r => r.balance_tzs, total: total('balance_tzs') },
    },
    {
      id: 'actions',
      enableHiding: false,
      cell: ({ row: { original: r } }) => (
        <RowActions
          actions={[
            { label: 'Open', icon: ExternalLink, href: `/sales/${r.id}` },
            { label: 'Edit', icon: Pencil, onSelect: () => open('sale', { record: r }) },
            { label: 'Record customer payment', icon: Wallet, onSelect: () => open('payment', { defaults: { payment_type: 'customer_sale', direction: 'in', related_id: r.id } }) },
            ...(r.status === 'reserved'
              ? [{ label: 'Complete sale', icon: CircleCheck, onSelect: () => confirm({ title: `Complete ${r.code}?`, description: 'The vehicle will be marked Sold and the sale counted in totals.', confirmLabel: 'Complete sale', onConfirm: () => setSaleStatus(r.id, 'completed') }) }]
              : []),
            ...(r.status !== 'cancelled'
              ? [{ label: 'Cancel sale', icon: Ban, onSelect: () => confirm({ title: `Cancel ${r.code}?`, description: 'The vehicle goes back to its previous status. Payments already received stay recorded — record a refund if money was returned.', confirmLabel: 'Cancel sale', destructive: true, onConfirm: () => setSaleStatus(r.id, 'cancelled') }) }]
              : []),
            { separator: true },
            { label: 'Archive', icon: Archive, destructive: true, onSelect: () => confirm({ title: `Archive ${r.code}?`, destructive: true, confirmLabel: 'Archive', onConfirm: () => archiveSale(r.id) }) },
          ]}
        />
      ),
      meta: { className: 'w-10 text-right' },
    },
  ]
  return (
    <>
      <DataTable
        data={rows}
        columns={columns}
        searchPlaceholder="Search sale, vehicle, buyer, phone…"
        filters={[{ column: 'status', title: 'Status', options: ['reserved', 'completed', 'cancelled'].map(v => ({ value: v, label: v[0].toUpperCase() + v.slice(1) })) }]}
        exportName="sales"
        rowHref={r => `/sales/${r.id}`}
        initialHidden={{ net_price_tzs: false }}
        empty={<EmptyState icon={BadgeDollarSign} title="No sales yet" description="Completing a sale marks the vehicle Sold and counts it in profit." action={<OpenFormButton kind="sale" label="Record sale" />} />}
      />
      {dialog}
    </>
  )
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------
export function PaymentsTable({ rows }: { rows: R[] }) {
  const { open } = useForms()
  const { confirm, dialog } = useConfirm()
  const columns: ColumnDef<R>[] = [
    { accessorKey: 'code', header: 'Reference', cell: codeCell(), meta: { label: 'Payment reference' } },
    dateCol('payment_date'),
    {
      accessorKey: 'direction',
      header: 'In / out',
      cell: ({ getValue }) => <DirectionBadge direction={getValue() as string} />,
      meta: { label: 'Direction', value: r => (r.direction === 'in' ? 'Money In' : 'Money Out') },
    },
    {
      accessorKey: 'payment_type',
      header: 'Type',
      cell: ({ getValue }) => paymentTypeLabel(getValue() as string),
      meta: { label: 'Payment type', value: r => paymentTypeLabel(r.payment_type) },
    },
    {
      id: 'for',
      accessorFn: r => r.related_code ?? r.vehicle_code ?? '',
      header: 'For',
      cell: ({ row: { original: r } }) => (
        <span className="num">
          {r.related_code ?? <span className="text-muted-foreground">Not linked</span>}
          {r.vehicle_code && r.related_code !== r.vehicle_code && <span className="text-muted-foreground"> · {r.vehicle_code}</span>}
          {r.container_code && <span className="text-muted-foreground"> · {r.container_code}</span>}
        </span>
      ),
      meta: { label: 'For', value: r => `${r.related_code ?? ''} ${r.vehicle_code ?? ''} ${r.container_code ?? ''}` },
    },
    {
      id: 'party',
      accessorFn: r => r.counterparty ?? r.supplier_name ?? r.buyer_name ?? '',
      header: 'Paid to / from',
      meta: { label: 'Counterparty', value: r => `${r.counterparty ?? ''} ${r.supplier_name ?? ''} ${r.buyer_name ?? ''} ${r.reference ?? ''}` },
    },
    { accessorKey: 'method', header: 'Method', meta: { label: 'Method' } },
    { accessorKey: 'currency', header: 'Cur.', meta: { label: 'Currency' } },
    {
      accessorKey: 'amount',
      header: 'Amount',
      cell: ({ row: { original: r } }) => <MoneyPair amount={r.amount} currency={r.currency} tzs={r.amount_tzs} />,
      sortingFn: sortNum('amount_tzs'),
      meta: { align: 'right', label: 'Amount (original)', value: r => r.amount },
    },
    {
      id: 'tzs_signed',
      accessorFn: r => (r.direction === 'in' ? 1 : -1) * Number(r.amount_tzs ?? 0),
      header: 'TZS (±)',
      cell: ({ row: { original: r } }) => <Money value={r.direction === 'in' ? r.amount_tzs : `-${r.amount_tzs ?? 0}`} tone="auto" className="font-medium" />,
      meta: {
        align: 'right',
        label: 'Amount TZS (signed)',
        value: r => (r.direction === 'in' ? r.amount_tzs : `-${r.amount_tzs}`),
        total: rows => <Money value={sumDecimal(rows.map(r => (r.direction === 'in' ? r.amount_tzs : `-${r.amount_tzs ?? 0}`)))} tone="auto" className="font-semibold" />,
      },
    },
    {
      id: 'actions',
      enableHiding: false,
      cell: ({ row: { original: r } }) => (
        <RowActions
          actions={[
            { label: 'Edit', icon: Pencil, onSelect: () => open('payment', { record: r }) },
            { separator: true },
            {
              label: 'Archive',
              icon: Archive,
              destructive: true,
              onSelect: () =>
                confirm({
                  title: `Archive payment ${r.code}?`,
                  description: 'Balances and paid status recalculate without this payment. For returned money prefer recording a refund (money in/out) so history stays complete.',
                  destructive: true,
                  confirmLabel: 'Archive',
                  onConfirm: () => archiveRecord('payment', r.id),
                }),
            },
          ]}
        />
      ),
      meta: { className: 'w-10 text-right' },
    },
  ]
  return (
    <>
      <DataTable
        data={rows}
        columns={columns}
        searchPlaceholder="Search reference, record, counterparty…"
        filters={[
          { column: 'direction', title: 'In / out', options: [{ value: 'in', label: 'Money in' }, { value: 'out', label: 'Money out' }] },
          { column: 'payment_type', title: 'Type' },
          { column: 'method', title: 'Method' },
          { column: 'currency', title: 'Currency' },
        ]}
        initialHidden={{ currency: false, method: false }}
        exportName="payments"
        onRowClick={r => open('payment', { record: r })}
        empty={<EmptyState icon={Wallet} title="No payments yet" description="Record every actual payment made or received. Linking it to a record updates paid status." action={<OpenFormButton kind="payment" label="Record payment" />} />}
      />
      {dialog}
    </>
  )
}

// ---------------------------------------------------------------------------
// Buyers & suppliers
// ---------------------------------------------------------------------------
export function BuyersTable({ rows }: { rows: R[] }) {
  const { open } = useForms()
  const { confirm, dialog } = useConfirm()
  const columns: ColumnDef<R>[] = [
    {
      accessorKey: 'full_name',
      header: 'Buyer',
      cell: ({ row: { original: r } }) => (
        <Link href={`/buyers/${r.id}`} className="leading-tight hover:underline">
          <div className="font-medium">{r.full_name}</div>
          <div className="num text-xs text-muted-foreground">{r.code}</div>
        </Link>
      ),
      meta: { label: 'Name', value: r => `${r.full_name} ${r.code}` },
    },
    { accessorKey: 'phone', header: 'Phone', cell: ({ getValue }) => <span className="num">{(getValue() as string) ?? '—'}</span>, meta: { label: 'Phone' } },
    { accessorKey: 'email', header: 'Email', meta: { label: 'Email' } },
    { accessorKey: 'location', header: 'Location', meta: { label: 'Location' } },
    { accessorKey: 'sales_count', header: 'Purchases', meta: { align: 'right', label: 'Vehicles bought' } },
    {
      accessorKey: 'total_tzs',
      header: 'Total value',
      cell: ({ getValue }) => <Money value={getValue() as string} />,
      sortingFn: sortNum('total_tzs'),
      meta: { align: 'right', label: 'Total value (TZS)', value: r => r.total_tzs, total: total('total_tzs') },
    },
    {
      accessorKey: 'balance_tzs',
      header: 'Owes',
      cell: ({ getValue }) => <Money value={getValue() as string} tone={Number(getValue()) > 0.5 ? 'neg' : undefined} muted={Number(getValue()) <= 0.5} />,
      sortingFn: sortNum('balance_tzs'),
      meta: { align: 'right', label: 'Balance (TZS)', value: r => r.balance_tzs, total: total('balance_tzs') },
    },
    dateCol('last_sale', 'Last purchase'),
    {
      id: 'actions',
      enableHiding: false,
      cell: ({ row: { original: r } }) => (
        <RowActions
          actions={[
            { label: 'Open', icon: ExternalLink, href: `/buyers/${r.id}` },
            { label: 'Edit', icon: Pencil, onSelect: () => open('buyer', { record: r }) },
            { separator: true },
            { label: 'Archive', icon: Archive, destructive: true, onSelect: () => confirm({ title: `Archive ${r.full_name}?`, destructive: true, confirmLabel: 'Archive', onConfirm: () => archiveRecord('buyer', r.id) }) },
          ]}
        />
      ),
      meta: { className: 'w-10 text-right' },
    },
  ]
  return (
    <>
      <DataTable
        data={rows}
        columns={columns}
        searchPlaceholder="Search name, phone, email…"
        exportName="buyers"
        rowHref={r => `/buyers/${r.id}`}
        initialHidden={{ email: false }}
        empty={<EmptyState icon={Users} title="No buyers yet" description="Buyers are added when you record a sale, or here." action={<OpenFormButton kind="buyer" label="Add buyer" />} />}
      />
      {dialog}
    </>
  )
}

export function SuppliersTable({ rows }: { rows: R[] }) {
  const { open } = useForms()
  const { confirm, dialog } = useConfirm()
  const columns: ColumnDef<R>[] = [
    {
      accessorKey: 'name',
      header: 'Supplier',
      cell: ({ row: { original: r } }) => (
        <Link href={`/suppliers/${r.id}`} className={cn('leading-tight hover:underline', !r.is_active && 'opacity-60')}>
          <div className="font-medium">{r.name}</div>
          <div className="num text-xs text-muted-foreground">{r.code}</div>
        </Link>
      ),
      meta: { label: 'Name', value: r => `${r.name} ${r.code} ${r.contact_person ?? ''}` },
    },
    { accessorKey: 'supplier_type', header: 'Type', meta: { label: 'Type' } },
    { accessorKey: 'country', header: 'Country', meta: { label: 'Country' } },
    { accessorKey: 'contact_person', header: 'Contact', meta: { label: 'Contact person' } },
    { accessorKey: 'phone', header: 'Phone', cell: ({ getValue }) => <span className="num">{(getValue() as string) ?? '—'}</span>, meta: { label: 'Phone' } },
    { accessorKey: 'record_count', header: 'Records', meta: { align: 'right', label: 'Records' } },
    {
      accessorKey: 'billed_tzs',
      header: 'Billed',
      cell: ({ getValue }) => <Money value={getValue() as string} />,
      sortingFn: sortNum('billed_tzs'),
      meta: { align: 'right', label: 'Billed (TZS)', value: r => r.billed_tzs, total: total('billed_tzs') },
    },
    {
      accessorKey: 'paid_tzs',
      header: 'Paid',
      cell: ({ getValue }) => <Money value={getValue() as string} />,
      sortingFn: sortNum('paid_tzs'),
      meta: { align: 'right', label: 'Paid (TZS)', value: r => r.paid_tzs, total: total('paid_tzs') },
    },
    {
      accessorKey: 'balance_tzs',
      header: 'Outstanding',
      cell: ({ getValue }) => <Money value={getValue() as string} className="font-medium" tone={Number(getValue()) < -0.5 ? 'pos' : undefined} />,
      sortingFn: sortNum('balance_tzs'),
      meta: { align: 'right', label: 'Outstanding (TZS)', value: r => r.balance_tzs, total: total('balance_tzs') },
    },
    {
      id: 'actions',
      enableHiding: false,
      cell: ({ row: { original: r } }) => (
        <RowActions
          actions={[
            { label: 'Open', icon: ExternalLink, href: `/suppliers/${r.id}` },
            { label: 'Edit', icon: Pencil, onSelect: () => open('supplier', { record: r }) },
            { separator: true },
            { label: 'Archive', icon: Archive, destructive: true, onSelect: () => confirm({ title: `Archive ${r.name}?`, destructive: true, confirmLabel: 'Archive', onConfirm: () => archiveRecord('supplier', r.id) }) },
          ]}
        />
      ),
      meta: { className: 'w-10 text-right' },
    },
  ]
  return (
    <>
      <DataTable
        data={rows}
        columns={columns}
        searchPlaceholder="Search supplier, contact…"
        filters={[{ column: 'supplier_type', title: 'Type' }, { column: 'country', title: 'Country' }]}
        exportName="suppliers"
        rowHref={r => `/suppliers/${r.id}`}
        initialHidden={{ contact_person: false }}
        empty={<EmptyState icon={Truck} title="No suppliers yet" description="Auctions, exporters, shipping lines, clearing agents, garages and exchange companies." action={<OpenFormButton kind="supplier" label="Add supplier" />} />}
      />
      {dialog}
    </>
  )
}

export { formatNumber }
