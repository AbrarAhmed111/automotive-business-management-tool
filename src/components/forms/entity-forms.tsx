'use client'
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useMemo, useState } from 'react'
import { useWatch } from 'react-hook-form'
import Decimal from 'decimal.js'
import { Plus, Search, Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import type { FormOptions } from '@/lib/data'
import {
  buyerSchema,
  containerSchema,
  expenseSchema,
  investmentSchema,
  paymentSchema,
  purchaseSchema,
  saleSchema,
  supplierSchema,
  vehicleSchema,
} from '@/lib/validations'
import {
  saveBuyer,
  saveContainer,
  saveExpense,
  saveInvestment,
  savePayment,
  savePurchase,
  saveSale,
  saveSupplier,
  saveVehicle,
} from '@/lib/actions/records'
import { CURRENCIES, type Currency, PAYMENT_TYPES, TRADE_CURRENCIES, PAYMENT_STATUS_LABEL } from '@/lib/constants'
import { convertToTzs, formatMoney, todayISO, toDecimal } from '@/lib/format'
import { FormShell, useEntityForm, useForms } from './form-host'
import {
  ComboField,
  DateField,
  Field,
  FormSection,
  Grid,
  MoneyRateFields,
  NumberField,
  ReadOnlyStat,
  SelectField,
  TextField,
  TextareaField,
  type Option,
} from './kit'

type Props = {
  options: FormOptions
  record: Record<string, any> | null
  defaults?: Record<string, any>
  onDone: (id?: string) => void
}

/** DB value -> input string. Numbers lose trailing zeros (508480.00 -> 508480). */
const s = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const n = (v: unknown) => {
  const d = toDecimal(v as string)
  return d ? d.toString() : ''
}
const opts = (values: string[]): Option[] => values.map(v => ({ value: v, label: v }))

function vehicleOptions(o: FormOptions, filter?: (v: any) => boolean): Option[] {
  return o.vehicles
    .filter(v => !filter || filter(v))
    .map(v => ({
      value: v.id,
      label: `${v.code} · ${v.label}`,
      hint: v.status,
      keywords: `${v.chassis_number ?? ''}`,
    }))
}
const supplierOptions = (o: FormOptions): Option[] =>
  o.suppliers.map(x => ({ value: x.id, label: x.name, hint: x.supplier_type, keywords: x.code }))
const containerOptions = (o: FormOptions): Option[] =>
  o.containers.map(c => ({
    value: c.id,
    label: `${c.code}${c.shipping_company ? ' · ' + c.shipping_company : ''}`,
    hint: c.bl_number ? `BL ${c.bl_number}` : `${c.vehicle_count} vehicles`,
  }))

function NewSupplierFooter({ form, name }: { form: any; name: string }) {
  const { open } = useForms()
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="w-full justify-start"
      onClick={() => open('supplier', { onSaved: id => form.setValue(name, id, { shouldDirty: true }) })}
    >
      <Plus /> New supplier
    </Button>
  )
}

// ---------------------------------------------------------------------------
// Vehicle
// ---------------------------------------------------------------------------
function VehicleForm({ options, record, defaults, onDone }: Props) {
  const r = record ?? {}
  const ctl = useEntityForm({
    schema: vehicleSchema,
    isEdit: !!record,
    onDone,
    resetKeep: ['source', 'status', 'container_id', 'purchase_date', 'make'],
    save: v => saveVehicle(record?.id ?? null, v),
    defaultValues: {
      code: s(r.code),
      source: s(r.source) || options.vehicleSources[0] || 'Japan Import',
      make: s(r.make),
      model: s(r.model),
      variant: s(r.variant),
      year: s(r.year),
      engine: s(r.engine),
      color: s(r.color),
      chassis_number: s(r.chassis_number),
      registration_number: s(r.registration_number),
      mileage: s(r.mileage),
      transmission: s(r.transmission),
      fuel_type: s(r.fuel_type),
      purchase_date: s(r.purchase_date),
      status: s(r.status) || 'Purchased',
      container_id: s(r.container_id),
      freight_share_pct: n(r.freight_share_pct),
      location: s(r.location),
      expected_price_tzs: n(r.expected_price_tzs),
      notes: s(r.notes),
      ...defaults,
    },
  })
  const { form } = ctl
  const containerId = useWatch({ control: form.control, name: 'container_id' })
  const container = options.containers.find(c => c.id === containerId)
  return (
    <FormShell ctl={ctl} onCancel={() => onDone()}>
      <FormSection title="Vehicle">
        <Grid>
          <TextField form={form} name="make" label="Make" required placeholder="TOYOTA" autoCapitalize="characters" />
          <TextField form={form} name="model" label="Model" required placeholder="VELLFIRE" />
          <TextField form={form} name="variant" label="Variant / grade" />
          <NumberField form={form} name="year" label="Year" placeholder="2015" inputMode="numeric" />
          <TextField form={form} name="color" label="Color" />
          <TextField form={form} name="engine" label="Engine" placeholder="2400cc" />
          <TextField form={form} name="chassis_number" label="Chassis number" className="sm:col-span-2" />
          <TextField form={form} name="registration_number" label="Registration number" />
          <NumberField form={form} name="mileage" label="Mileage (km)" inputMode="numeric" />
          <SelectField
            form={form}
            name="transmission"
            label="Transmission"
            allowNone
            options={opts(['Automatic', 'Manual', 'CVT', 'Other'])}
          />
          <SelectField
            form={form}
            name="fuel_type"
            label="Fuel"
            allowNone
            options={opts(['Petrol', 'Diesel', 'Hybrid', 'Electric', 'Other'])}
          />
        </Grid>
      </FormSection>
      <FormSection title="Logistics & status">
        <Grid>
          <SelectField form={form} name="source" label="Source" options={opts(options.vehicleSources)} required />
          <DateField form={form} name="purchase_date" label="Purchase date" />
          <SelectField
            form={form}
            name="status"
            label="Current status"
            required
            options={options.statuses.map(x => ({ value: x.name, label: x.name }))}
            hint="Reserved and Sold are set automatically by sales."
          />
          <TextField form={form} name="location" label="Location" placeholder="Dar es Salaam yard" />
          <ComboField
            form={form}
            name="container_id"
            label="Container"
            allowNone
            options={containerOptions(options)}
            hint="Freight is split across the vehicles in a container."
          />
          <NumberField
            form={form}
            name="freight_share_pct"
            label="Freight share % (optional)"
            placeholder="Equal split"
            disabled={!containerId}
            hint={container ? `Blank = equal share of the remainder (${container.vehicle_count} vehicles linked)` : 'Select a container first'}
          />
        </Grid>
      </FormSection>
      <FormSection title="Pricing & notes" tone="money">
        <Grid>
          <NumberField
            form={form}
            name="expected_price_tzs"
            label="Expected selling price (TZS)"
            hint="Used only for the expected-profit estimate."
          />
          <TextField form={form} name="code" label="Vehicle ID" placeholder="Auto (VEH-0001)" hint={record ? undefined : 'Leave blank to generate'} />
        </Grid>
        <TextareaField form={form} name="notes" label="Notes" />
      </FormSection>
    </FormShell>
  )
}

// ---------------------------------------------------------------------------
// Container
// ---------------------------------------------------------------------------
function VehiclePicker({
  options,
  value,
  onChange,
  containerId,
}: {
  options: FormOptions
  value: string[]
  onChange: (v: string[]) => void
  containerId: string | null
}) {
  const [q, setQ] = useState('')
  const list = options.vehicles.filter(
    v => !v.container_id || v.container_id === containerId || value.includes(v.id),
  )
  const term = q.trim().toLowerCase()
  const shown = term
    ? list.filter(v => `${v.code} ${v.label} ${v.chassis_number ?? ''}`.toLowerCase().includes(term))
    : list
  return (
    <div className="rounded-lg border">
      <div className="flex items-center gap-2 border-b px-2.5">
        <Search className="size-4 text-muted-foreground" />
        <input
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="Filter vehicles…"
          className="h-9 flex-1 bg-transparent text-sm outline-none"
        />
        <span className="num text-xs text-muted-foreground">{value.length} selected</span>
      </div>
      <div className="scrollbar-thin max-h-56 overflow-y-auto p-1">
        {shown.length === 0 && <p className="px-2 py-3 text-xs text-muted-foreground">No unassigned vehicles.</p>}
        {shown.map(v => {
          const on = value.includes(v.id)
          return (
            <button
              type="button"
              key={v.id}
              onClick={() => onChange(on ? value.filter(x => x !== v.id) : [...value, v.id])}
              className={cn(
                'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted',
                on && 'bg-muted/70',
              )}
            >
              <span
                className={cn(
                  'grid size-4 place-items-center rounded border',
                  on ? 'border-primary bg-primary text-primary-foreground' : 'border-input',
                )}
              >
                {on && <Check className="size-3" />}
              </span>
              <span className="num font-medium">{v.code}</span>
              <span className="truncate text-muted-foreground">{v.label}</span>
              <span className="ml-auto truncate text-xs text-muted-foreground">{v.chassis_number}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function ContainerForm({ options, record, defaults, onDone }: Props) {
  const r = record ?? {}
  const initialVehicles = useMemo(
    () => (record ? options.vehicles.filter(v => v.container_id === record.id).map(v => v.id) : []),
    [options.vehicles, record],
  )
  const [vehicleIds, setVehicleIds] = useState<string[]>(initialVehicles)
  const ctl = useEntityForm({
    schema: containerSchema,
    isEdit: !!record,
    onDone,
    save: v => saveContainer(record?.id ?? null, v, vehicleIds),
    defaultValues: {
      code: s(r.code),
      shipment_date: s(r.shipment_date),
      supplier_id: s(r.supplier_id),
      shipping_company: s(r.shipping_company),
      container_ref: s(r.container_ref),
      bl_number: s(r.bl_number),
      freight_amount: n(r.freight_amount),
      currency: (s(r.freight_currency) || 'JPY') as Currency,
      rate: n(r.rate),
      notes: s(r.notes),
      ...defaults,
    },
  })
  const { form } = ctl
  const [amount, currency, rate] = useWatch({ control: form.control, name: ['freight_amount', 'currency', 'rate'] })
  const tzs = convertToTzs(amount, currency, rate)
  const each = tzs && vehicleIds.length ? tzs.div(vehicleIds.length) : null
  return (
    <FormShell ctl={ctl} onCancel={() => onDone()}>
      <FormSection title="Shipment">
        <Grid>
          <TextField form={form} name="code" label="Container ID" placeholder="Auto (CONT-0001)" />
          <DateField form={form} name="shipment_date" label="Shipment date" />
          <ComboField
            form={form}
            name="supplier_id"
            label="Shipping supplier"
            allowNone
            options={supplierOptions(options)}
            footer={<NewSupplierFooter form={form} name="supplier_id" />}
          />
          <TextField form={form} name="shipping_company" label="Shipping company / agent" placeholder="MAERSK" />
          <TextField form={form} name="container_ref" label="Container ref. no." />
          <TextField form={form} name="bl_number" label="Bill of lading (BL) no." />
        </Grid>
      </FormSection>
      <FormSection
        title="Total freight"
        tone="money"
        description="Enter the container's total freight once here — never again as a vehicle expense."
      >
        <MoneyRateFields
          form={form}
          amountName="freight_amount"
          amountLabel="Freight amount"
          currencies={TRADE_CURRENCIES}
          defaultRates={options.defaultRates}
          required={false}
        />
      </FormSection>
      <FormSection title="Vehicles in this container">
        <VehiclePicker options={options} value={vehicleIds} onChange={setVehicleIds} containerId={record?.id ?? null} />
        {each && (
          <p className="num text-xs text-muted-foreground">
            Equal split: <span className="font-medium text-foreground">{formatMoney(each.toString(), 'TZS')}</span> per vehicle
            · set custom shares on the container page.
          </p>
        )}
      </FormSection>
      <TextareaField form={form} name="notes" label="Notes" />
    </FormShell>
  )
}

// ---------------------------------------------------------------------------
// Purchase
// ---------------------------------------------------------------------------
function PurchaseForm({ options, record, defaults, onDone }: Props) {
  const r = record ?? {}
  const ctl = useEntityForm({
    schema: purchaseSchema,
    isEdit: !!record,
    onDone,
    resetKeep: ['purchase_date', 'currency', 'rate', 'purchase_source', 'supplier_id'],
    save: v => savePurchase(record?.id ?? null, v),
    defaultValues: {
      code: s(r.code),
      vehicle_id: s(r.vehicle_id),
      purchase_source: s(r.purchase_source) || options.purchaseSources[0] || '',
      purchase_date: record ? s(r.purchase_date) : todayISO(),
      supplier_id: s(r.supplier_id),
      seller_text: s(r.seller_text),
      currency: (s(r.currency) || 'JPY') as Currency,
      amount: n(r.amount),
      rate: n(r.rate) || (options.defaultRates.JPY ?? ''),
      document_ref: s(r.document_ref),
      notes: s(r.notes),
      ...defaults,
    },
  })
  const { form } = ctl
  const vehicleId = useWatch({ control: form.control, name: 'vehicle_id' })
  const v = options.vehicles.find(x => x.id === vehicleId)
  return (
    <FormShell ctl={ctl} onCancel={() => onDone()}>
      <FormSection title="Vehicle">
        <ComboField
          form={form}
          name="vehicle_id"
          label="Vehicle"
          required
          options={vehicleOptions(options)}
          placeholder="Search code, make, model, chassis…"
          disabled={!!record}
          hint={v ? `${v.label}${v.chassis_number ? ' · ' + v.chassis_number : ''}` : undefined}
        />
      </FormSection>
      <FormSection title="Purchase">
        <Grid>
          <DateField form={form} name="purchase_date" label="Purchase date" />
          <SelectField form={form} name="purchase_source" label="Purchase source" allowNone options={opts(options.purchaseSources)} />
          <ComboField
            form={form}
            name="supplier_id"
            label="Auction / seller (supplier)"
            allowNone
            options={supplierOptions(options)}
            footer={<NewSupplierFooter form={form} name="supplier_id" />}
          />
          <TextField form={form} name="seller_text" label="Auction / seller notes" placeholder="USS Tokyo lot 1234" />
        </Grid>
      </FormSection>
      <FormSection title="Buying price" tone="money" description="Record the agreed price. Money actually paid is recorded under Payments.">
        <MoneyRateFields form={form} amountLabel="Buying price" currencies={TRADE_CURRENCIES} defaultRates={options.defaultRates} />
      </FormSection>
      <Grid>
        <TextField form={form} name="document_ref" label="Document reference / link" />
        <TextField form={form} name="code" label="Purchase ID" placeholder="Auto (PUR-0001)" />
      </Grid>
      <TextareaField form={form} name="notes" label="Notes" />
    </FormShell>
  )
}

// ---------------------------------------------------------------------------
// Expense
// ---------------------------------------------------------------------------
function ExpenseForm({ options, record, defaults, onDone }: Props) {
  const r = record ?? {}
  const initialScope = record ? (record.vehicle_id ? 'vehicle' : 'general') : defaults?.scope ?? 'vehicle'
  const [scope, setScope] = useState<'vehicle' | 'general'>(initialScope)
  const { scope: _ignored, ...restDefaults } = defaults ?? {}
  void _ignored
  const ctl = useEntityForm({
    schema: expenseSchema,
    isEdit: !!record,
    onDone,
    resetKeep: ['expense_date', 'currency', 'rate', 'vehicle_id'],
    save: v => saveExpense(record?.id ?? null, { ...v, vehicle_id: scope === 'general' ? '' : v.vehicle_id }),
    defaultValues: {
      code: s(r.code),
      expense_date: record ? s(r.expense_date) : todayISO(),
      vehicle_id: s(r.vehicle_id),
      category_id: s(r.category_id),
      description: s(r.description),
      currency: (s(r.currency) || 'TZS') as Currency,
      amount: n(r.amount),
      rate: n(r.rate),
      supplier_id: s(r.supplier_id),
      payee: s(r.payee),
      receipt_ref: s(r.receipt_ref),
      notes: s(r.notes),
      ...restDefaults,
    },
  })
  const { form } = ctl
  const categories = options.categories.filter(c => c.type === scope)
  return (
    <FormShell ctl={ctl} onCancel={() => onDone()}>
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1" role="radiogroup" aria-label="Expense type">
        {(
          [
            ['vehicle', 'Vehicle cost', 'Adds to landed cost'],
            ['general', 'General business', 'Rent, salaries, overheads'],
          ] as const
        ).map(([val, label, hint]) => (
          <button
            key={val}
            type="button"
            role="radio"
            aria-checked={scope === val}
            onClick={() => {
              setScope(val)
              form.setValue('category_id', '')
            }}
            className={cn(
              'rounded-md px-3 py-2 text-left transition-all',
              scope === val ? 'bg-background shadow-sm ring-1 ring-border' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <div className="text-sm font-medium">{label}</div>
            <div className="text-[11px] text-muted-foreground">{hint}</div>
          </button>
        ))}
      </div>
      <FormSection title="Expense">
        <Grid>
          {scope === 'vehicle' && (
            <ComboField
              form={form}
              name="vehicle_id"
              label="Vehicle"
              required
              options={vehicleOptions(options)}
              className="sm:col-span-2"
            />
          )}
          <SelectField
            form={form}
            name="category_id"
            label="Category"
            required
            options={categories.map(c => ({ value: c.id, label: c.name }))}
          />
          <DateField form={form} name="expense_date" label="Date" />
          <TextField form={form} name="description" label="Description" className="sm:col-span-2" />
        </Grid>
      </FormSection>
      <FormSection title="Amount" tone="money">
        <MoneyRateFields form={form} currencies={TRADE_CURRENCIES} defaultRates={options.defaultRates} />
      </FormSection>
      <FormSection title="Paid to">
        <Grid>
          <ComboField
            form={form}
            name="supplier_id"
            label="Supplier"
            allowNone
            options={supplierOptions(options)}
            footer={<NewSupplierFooter form={form} name="supplier_id" />}
          />
          <TextField form={form} name="payee" label="Payee (if not a supplier)" />
          <TextField form={form} name="receipt_ref" label="Receipt reference / link" />
          <TextField form={form} name="code" label="Expense ID" placeholder="Auto (EXP-0001)" />
        </Grid>
        <TextareaField form={form} name="notes" label="Notes" rows={2} />
      </FormSection>
    </FormShell>
  )
}

// ---------------------------------------------------------------------------
// Investment (PKR -> JPY)
// ---------------------------------------------------------------------------
function InvestmentForm({ options, record, defaults, onDone }: Props) {
  const r = record ?? {}
  const ctl = useEntityForm({
    schema: investmentSchema,
    isEdit: !!record,
    onDone,
    save: v => saveInvestment(record?.id ?? null, v),
    defaultValues: {
      code: s(r.code),
      txn_date: record ? s(r.txn_date) : todayISO(),
      transfer_ref: s(r.transfer_ref),
      amount_pkr: n(r.amount_pkr),
      bank_charges_pkr: n(r.bank_charges_pkr) === '0' ? '' : n(r.bank_charges_pkr),
      rate_jpy_per_pkr: n(r.rate_jpy_per_pkr) || (options.defaultRates.PKR_JPY ?? ''),
      conversion_charges_jpy: n(r.conversion_charges_jpy) === '0' ? '' : n(r.conversion_charges_jpy),
      supplier_id: s(r.supplier_id),
      exchange_company: s(r.exchange_company),
      notes: s(r.notes),
      ...defaults,
    },
  })
  const { form } = ctl
  const [amt, bank, rate, conv] = useWatch({
    control: form.control,
    name: ['amount_pkr', 'bank_charges_pkr', 'rate_jpy_per_pkr', 'conversion_charges_jpy'],
  })
  const a = toDecimal(amt?.replace(/,/g, ''))
  const b = toDecimal(bank?.replace(/,/g, '')) ?? new Decimal(0)
  const rt = toDecimal(rate?.replace(/,/g, ''))
  const c = toDecimal(conv?.replace(/,/g, '')) ?? new Decimal(0)
  const net = a ? a.sub(b) : null
  const jpy = net && rt ? net.mul(rt) : null
  const netJpy = jpy ? jpy.sub(c) : null
  const fees = rt && rt.gt(0) ? b.add(c.div(rt)) : b
  return (
    <FormShell ctl={ctl} onCancel={() => onDone()}>
      <FormSection title="Transfer">
        <Grid>
          <DateField form={form} name="txn_date" label="Transaction date" required />
          <TextField form={form} name="transfer_ref" label="Transfer reference" />
          <ComboField
            form={form}
            name="supplier_id"
            label="Exchange company / bank"
            allowNone
            options={supplierOptions(options)}
            footer={<NewSupplierFooter form={form} name="supplier_id" />}
          />
          <TextField form={form} name="exchange_company" label="Exchange company (text)" />
        </Grid>
      </FormSection>
      <FormSection title="Amounts" tone="money" description="Enter the ACTUAL rate received. Old rows are never recalculated.">
        <Grid>
          <NumberField form={form} name="amount_pkr" label="Amount sent (PKR)" required />
          <NumberField form={form} name="bank_charges_pkr" label="Bank transfer charges (PKR)" placeholder="0" />
          <NumberField form={form} name="rate_jpy_per_pkr" label="Actual rate (JPY per 1 PKR)" required placeholder="e.g. 0.53" />
          <NumberField form={form} name="conversion_charges_jpy" label="Conversion charges (JPY)" placeholder="0" />
        </Grid>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <ReadOnlyStat label="Net PKR converted" value={net ? formatMoney(net.toString(), 'PKR') : '—'} />
          <ReadOnlyStat label="JPY received" value={jpy ? formatMoney(jpy.toString(), 'JPY') : '—'} />
          <ReadOnlyStat label="Net JPY available" value={netJpy ? formatMoney(netJpy.toString(), 'JPY') : '—'} tone="pos" />
          <ReadOnlyStat label="Total fees (PKR eq.)" value={formatMoney(fees.toString(), 'PKR')} />
        </div>
      </FormSection>
      <Grid>
        <TextField form={form} name="code" label="Reference ID" placeholder="Auto (INV-0001)" />
      </Grid>
      <TextareaField form={form} name="notes" label="Notes" rows={2} />
    </FormShell>
  )
}

// ---------------------------------------------------------------------------
// Sale
// ---------------------------------------------------------------------------
function SaleForm({ options, record, defaults, onDone }: Props) {
  const r = record ?? {}
  const [newBuyer, setNewBuyer] = useState(false)
  const ctl = useEntityForm({
    schema: saleSchema,
    isEdit: !!record,
    onDone,
    save: v => saveSale(record?.id ?? null, newBuyer ? { ...v, buyer_id: '' } : { ...v, new_buyer_name: '', new_buyer_phone: '' }),
    defaultValues: {
      code: s(r.code),
      vehicle_id: s(r.vehicle_id),
      buyer_id: s(r.buyer_id),
      new_buyer_name: '',
      new_buyer_phone: '',
      sale_date: record ? s(r.sale_date) : todayISO(),
      currency: (s(r.currency) || 'TZS') as Currency,
      price: n(r.price),
      rate: n(r.rate),
      discount_tzs: n(r.discount_tzs) === '0' ? '' : n(r.discount_tzs),
      selling_expenses_tzs: n(r.selling_expenses_tzs) === '0' ? '' : n(r.selling_expenses_tzs),
      status: (s(r.status) || 'completed') as 'completed',
      notes: s(r.notes),
      ...defaults,
    },
  })
  const { form } = ctl
  const [vehicleId, price, currency, rate, discount, sellExp, status] = useWatch({
    control: form.control,
    name: ['vehicle_id', 'price', 'currency', 'rate', 'discount_tzs', 'selling_expenses_tzs', 'status'],
  })
  const v = options.vehicles.find(x => x.id === vehicleId)
  const priceTzs = convertToTzs(price?.replace(/,/g, ''), currency, rate?.replace(/,/g, ''))
  const net = priceTzs ? priceTzs.sub(toDecimal(discount?.replace(/,/g, '')) ?? 0) : null
  const landed = toDecimal(v?.landed_cost_tzs)
  const profit = net && landed ? net.sub(landed).sub(toDecimal(sellExp?.replace(/,/g, '')) ?? 0) : null
  const margin = profit && net && !net.isZero() ? profit.div(net).mul(100) : null
  const available = (x: any) => !x.sale_id || x.id === r.vehicle_id

  return (
    <FormShell ctl={ctl} onCancel={() => onDone()}>
      <FormSection title="Vehicle & buyer">
        <ComboField
          form={form}
          name="vehicle_id"
          label="Vehicle"
          required
          disabled={!!record}
          options={vehicleOptions(options, available)}
          emptyText="No vehicles without an active sale"
          onValueChange={id => {
            const veh = options.vehicles.find(x => x.id === id)
            if (veh?.expected_price_tzs && !form.getValues('price')) form.setValue('price', n(veh.expected_price_tzs))
          }}
        />
        {newBuyer ? (
          <Grid>
            <TextField form={form} name="new_buyer_name" label="New buyer name" required />
            <TextField form={form} name="new_buyer_phone" label="Phone" type="tel" />
            <button
              type="button"
              className="text-left text-xs text-muted-foreground hover:text-foreground sm:col-span-2"
              onClick={() => setNewBuyer(false)}
            >
              ← Choose an existing buyer
            </button>
          </Grid>
        ) : (
          <ComboField
            form={form}
            name="buyer_id"
            label="Buyer"
            allowNone
            options={options.buyers.map(b => ({ value: b.id, label: b.full_name, hint: b.phone ?? b.code }))}
            footer={
              <Button type="button" variant="ghost" size="sm" className="w-full justify-start" onClick={() => setNewBuyer(true)}>
                <Plus /> New buyer
              </Button>
            }
          />
        )}
      </FormSection>
      <FormSection title="Status">
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1" role="radiogroup">
          {(
            [
              ['reserved', 'Reserved', 'Not counted as sold'],
              ['completed', 'Completed', 'Vehicle → Sold'],
              ['cancelled', 'Cancelled', 'Not counted'],
            ] as const
          ).map(([val, label, hint]) => (
            <button
              key={val}
              type="button"
              role="radio"
              aria-checked={status === val}
              onClick={() => form.setValue('status', val, { shouldDirty: true })}
              className={cn(
                'rounded-md px-2 py-1.5 text-left transition-all',
                status === val ? 'bg-background shadow-sm ring-1 ring-border' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <div className="text-sm font-medium">{label}</div>
              <div className="text-[11px] text-muted-foreground">{hint}</div>
            </button>
          ))}
        </div>
        <DateField form={form} name="sale_date" label="Sale date" />
      </FormSection>
      <FormSection title="Price" tone="money">
        <MoneyRateFields form={form} amountName="price" amountLabel="Selling price" currencies={TRADE_CURRENCIES} defaultRates={options.defaultRates} />
        <Grid>
          <NumberField form={form} name="discount_tzs" label="Discount (TZS)" placeholder="0" />
          <NumberField form={form} name="selling_expenses_tzs" label="Selling expenses (TZS)" placeholder="0" hint="Commission, handover costs…" />
        </Grid>
        {v && (
          <div className="grid grid-cols-3 gap-2">
            <ReadOnlyStat label="Landed cost" value={formatMoney(v.landed_cost_tzs, 'TZS')} />
            <ReadOnlyStat label="Net sale" value={net ? formatMoney(net.toString(), 'TZS') : '—'} />
            <ReadOnlyStat
              label={status === 'completed' ? 'Profit / loss' : 'Profit if completed'}
              value={profit ? `${formatMoney(profit.toString(), 'TZS')}${margin ? ` · ${margin.toFixed(1)}%` : ''}` : '—'}
              tone={profit ? (profit.isNegative() ? 'neg' : 'pos') : undefined}
            />
          </div>
        )}
      </FormSection>
      <Grid>
        <TextField form={form} name="code" label="Sale ID" placeholder="Auto (SAL-0001)" />
      </Grid>
      <TextareaField form={form} name="notes" label="Notes" rows={2} />
    </FormShell>
  )
}

// ---------------------------------------------------------------------------
// Payment
// ---------------------------------------------------------------------------
function PaymentForm({ options, record, defaults, onDone }: Props) {
  const r = record ?? {}
  const ctl = useEntityForm({
    schema: paymentSchema,
    isEdit: !!record,
    onDone,
    resetKeep: ['payment_date', 'payment_type', 'direction', 'currency', 'rate', 'method'],
    save: v => savePayment(record?.id ?? null, v),
    defaultValues: {
      code: s(r.code),
      payment_date: record ? s(r.payment_date) : todayISO(),
      direction: (s(r.direction) || 'out') as 'out',
      payment_type: s(r.payment_type) || 'vehicle_purchase',
      related_id: s(r.related_id),
      vehicle_id: s(r.vehicle_id),
      container_id: s(r.container_id),
      supplier_id: s(r.supplier_id),
      buyer_id: s(r.buyer_id),
      counterparty: s(r.counterparty),
      currency: (s(r.currency) || 'TZS') as Currency,
      amount: n(r.amount),
      rate: n(r.rate),
      method: s(r.method) || options.paymentMethods[1] || '',
      reference: s(r.reference),
      notes: s(r.notes),
      ...defaults,
    },
  })
  const { form } = ctl
  const [type, direction, relatedId] = useWatch({ control: form.control, name: ['payment_type', 'direction', 'related_id'] })
  const typeInfo = PAYMENT_TYPES.find(t => t.value === type)

  const relatedOptions: (Option & { currency?: string; remaining?: string })[] = useMemo(() => {
    const status = (x: any) => PAYMENT_STATUS_LABEL[x.payment_status] ?? ''
    const remaining = (x: any, amountKey = 'amount', tzsKey = 'amount_tzs') => {
      const amt = toDecimal(x[amountKey])
      const tzs = toDecimal(x[tzsKey])
      const bal = toDecimal(x.balance_tzs)
      if (!amt || !tzs || !bal || tzs.isZero()) return undefined
      return amt.mul(bal).div(tzs).toDecimalPlaces(2).toString()
    }
    switch (type) {
      case 'vehicle_purchase':
        return options.purchases.map(p => ({
          value: p.id,
          label: `${p.code} · ${p.vehicle_code} ${p.vehicle_name}`,
          hint: `${status(p)} · ${formatMoney(p.amount, p.currency)}`,
          currency: p.currency,
          remaining: remaining(p),
        }))
      case 'container_freight':
        return options.containers
          .filter(c => c.freight_amount)
          .map(c => ({
            value: c.id,
            label: `${c.code}${c.shipping_company ? ' · ' + c.shipping_company : ''}`,
            hint: `${status(c)} · ${formatMoney(c.freight_amount, c.freight_currency ?? 'TZS')}`,
            currency: c.freight_currency ?? 'TZS',
            remaining: remaining(c, 'freight_amount', 'freight_tzs'),
          }))
      case 'vehicle_expense':
      case 'general_expense':
        return options.expenses
          .filter(e => (type === 'vehicle_expense' ? e.vehicle_id : !e.vehicle_id))
          .map(e => ({
            value: e.id,
            label: `${e.code} · ${e.category_name}${e.vehicle_code ? ' · ' + e.vehicle_code : ''}`,
            hint: `${status(e)} · ${formatMoney(e.amount, e.currency)}`,
            currency: e.currency,
            remaining: remaining(e),
          }))
      case 'customer_sale':
        return options.sales.map(x => ({
          value: x.id,
          label: `${x.code} · ${x.vehicle_code} ${x.vehicle_name}`,
          hint: `${x.buyer_name ?? 'No buyer'} · balance ${formatMoney(x.balance_tzs, 'TZS')}`,
          currency: 'TZS',
          remaining: toDecimal(x.balance_tzs)?.gt(0) ? toDecimal(x.balance_tzs)!.toString() : undefined,
        }))
      default:
        return []
    }
  }, [type, options])

  const related = relatedOptions.find(o => o.value === relatedId)
  const relatedLabel: Record<string, string> = {
    vehicle_purchase: 'Purchase being paid',
    container_freight: 'Container freight being paid',
    vehicle_expense: 'Vehicle expense being paid',
    general_expense: 'Business expense being paid',
    customer_sale: 'Sale this payment is for',
  }

  return (
    <FormShell ctl={ctl} onCancel={() => onDone()}>
      <FormSection title="What is this payment?">
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {PAYMENT_TYPES.map(t => (
            <button
              key={t.value}
              type="button"
              onClick={() => {
                form.setValue('payment_type', t.value, { shouldDirty: true })
                form.setValue('related_id', '')
                if (t.direction) form.setValue('direction', t.direction)
              }}
              className={cn(
                'rounded-lg border px-2.5 py-2 text-left text-sm transition-all',
                type === t.value
                  ? 'border-primary/40 bg-primary/5 font-medium ring-1 ring-primary/20 dark:border-brand/50 dark:bg-brand/10'
                  : 'text-muted-foreground hover:border-foreground/20 hover:text-foreground',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1" role="radiogroup" aria-label="Direction">
          {(
            [
              ['out', 'Money out', 'Paid by the business'],
              ['in', 'Money in', 'Received by the business'],
            ] as const
          ).map(([val, label, hint]) => (
            <button
              key={val}
              type="button"
              role="radio"
              aria-checked={direction === val}
              onClick={() => form.setValue('direction', val, { shouldDirty: true })}
              className={cn(
                'rounded-md px-3 py-1.5 text-left transition-all',
                direction === val ? 'bg-background shadow-sm ring-1 ring-border' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <div className={cn('text-sm font-medium', direction === val && (val === 'in' ? 'text-positive' : 'text-negative'))}>
                {label}
              </div>
              <div className="text-[11px] text-muted-foreground">{hint}</div>
            </button>
          ))}
        </div>
        {typeInfo?.related && (
          <ComboField
            form={form}
            name="related_id"
            label={relatedLabel[type] ?? 'Related record'}
            allowNone
            options={relatedOptions}
            hint={
              related?.remaining
                ? (
                    <button
                      type="button"
                      className="underline-offset-2 hover:text-foreground hover:underline"
                      onClick={() => {
                        form.setValue('currency', related.currency ?? 'TZS')
                        form.setValue('amount', related.remaining!, { shouldValidate: true })
                      }}
                    >
                      Fill remaining balance: {formatMoney(related.remaining, related.currency ?? 'TZS')}
                    </button>
                  )
                : 'Linking a payment updates the paid / unpaid status of that record.'
            }
            onValueChange={id => {
              const o = relatedOptions.find(x => x.value === id)
              if (o?.currency) {
                form.setValue('currency', o.currency)
                if (o.currency === 'TZS') form.setValue('rate', '')
                else if (!form.getValues('rate') && options.defaultRates[o.currency])
                  form.setValue('rate', options.defaultRates[o.currency])
              }
            }}
          />
        )}
      </FormSection>
      <FormSection title="Amount" tone="money">
        <Grid>
          <DateField form={form} name="payment_date" label="Payment date" required />
          <SelectField form={form} name="method" label="Method" allowNone options={opts(options.paymentMethods)} />
        </Grid>
        <MoneyRateFields form={form} currencies={CURRENCIES} defaultRates={options.defaultRates} />
      </FormSection>
      <FormSection title="Details">
        <Grid>
          <TextField form={form} name="counterparty" label={direction === 'in' ? 'Received from' : 'Paid to'} />
          <TextField form={form} name="reference" label="Bank / receipt reference" />
          {!typeInfo?.related && (
            <ComboField form={form} name="vehicle_id" label="Vehicle (optional)" allowNone options={vehicleOptions(options)} />
          )}
          <TextField form={form} name="code" label="Payment reference" placeholder="Auto (PAY-0001)" />
        </Grid>
        <TextareaField form={form} name="notes" label="Notes" rows={2} />
      </FormSection>
    </FormShell>
  )
}

// ---------------------------------------------------------------------------
// Buyer / supplier
// ---------------------------------------------------------------------------
function BuyerForm({ record, defaults, onDone }: Props) {
  const r = record ?? {}
  const ctl = useEntityForm({
    schema: buyerSchema,
    isEdit: !!record,
    onDone,
    save: v => saveBuyer(record?.id ?? null, v),
    defaultValues: {
      code: s(r.code),
      full_name: s(r.full_name),
      phone: s(r.phone),
      email: s(r.email),
      location: s(r.location),
      notes: s(r.notes),
      ...defaults,
    },
  })
  const { form } = ctl
  return (
    <FormShell ctl={ctl} onCancel={() => onDone()}>
      <Grid>
        <TextField form={form} name="full_name" label="Full name" required className="sm:col-span-2" />
        <TextField form={form} name="phone" label="Phone" type="tel" />
        <TextField form={form} name="email" label="Email" type="email" />
        <TextField form={form} name="location" label="Location" />
        <TextField form={form} name="code" label="Buyer code" placeholder="Auto (BUY-0001)" />
      </Grid>
      <TextareaField form={form} name="notes" label="Private notes" />
    </FormShell>
  )
}

function SupplierForm({ options, record, defaults, onDone }: Props) {
  const r = record ?? {}
  const ctl = useEntityForm({
    schema: supplierSchema,
    isEdit: !!record,
    onDone,
    save: v => saveSupplier(record?.id ?? null, v),
    defaultValues: {
      code: s(r.code),
      name: s(r.name),
      supplier_type: s(r.supplier_type) || options.supplierTypes[0] || 'Other',
      country: s(r.country),
      contact_person: s(r.contact_person),
      phone: s(r.phone),
      email: s(r.email),
      address: s(r.address),
      notes: s(r.notes),
      is_active: r.is_active ?? true,
      ...defaults,
    },
  })
  const { form } = ctl
  const active = useWatch({ control: form.control, name: 'is_active' })
  return (
    <FormShell ctl={ctl} onCancel={() => onDone()}>
      <Grid>
        <TextField form={form} name="name" label="Name" required className="sm:col-span-2" />
        <SelectField form={form} name="supplier_type" label="Type" required options={opts(options.supplierTypes)} />
        <SelectField form={form} name="country" label="Country" allowNone options={opts(['Japan', 'Tanzania', 'Pakistan', 'UAE', 'Other'])} />
        <TextField form={form} name="contact_person" label="Contact person" />
        <TextField form={form} name="phone" label="Phone" type="tel" />
        <TextField form={form} name="email" label="Email" type="email" />
        <TextField form={form} name="code" label="Supplier code" placeholder="Auto (SUP-0001)" />
        <TextField form={form} name="address" label="Address" className="sm:col-span-2" />
      </Grid>
      <TextareaField form={form} name="notes" label="Notes" />
      {record && (
        <Field label="Status">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!!active} onChange={e => form.setValue('is_active', e.target.checked, { shouldDirty: true })} />
            Active (shown in dropdowns)
          </label>
        </Field>
      )}
    </FormShell>
  )
}

export const ENTITY_FORMS: Record<
  string,
  { title: string; description: string; Component: (p: Props) => React.ReactNode }
> = {
  vehicle: { title: 'Vehicle', description: 'One record per vehicle. Costs and sales link to it.', Component: VehicleForm },
  container: {
    title: 'Container',
    description: 'Freight is entered once and split across the vehicles inside.',
    Component: ContainerForm,
  },
  purchase: { title: 'Purchase', description: 'The agreed buying price with the actual exchange rate.', Component: PurchaseForm },
  expense: { title: 'Expense', description: 'A vehicle cost or a general business overhead.', Component: ExpenseForm },
  investment: {
    title: 'Investment',
    description: 'Capital sent in PKR and converted to JPY. Not a vehicle cost.',
    Component: InvestmentForm,
  },
  sale: { title: 'Sale', description: 'Completing a sale marks the vehicle Sold automatically.', Component: SaleForm },
  payment: { title: 'Payment', description: 'Actual money in or out. Payments settle records — they never add cost.', Component: PaymentForm },
  buyer: { title: 'Buyer', description: 'People and companies who buy vehicles.', Component: BuyerForm },
  supplier: { title: 'Supplier', description: 'Auctions, exporters, shipping, clearing agents, garages…', Component: SupplierForm },
}

