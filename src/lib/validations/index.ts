import { z } from 'zod'
import { CURRENCIES, PAYMENT_TYPES } from '@/lib/constants'

/*
 * Shared form + server schemas. Form fields are strings (what inputs produce);
 * the schemas trim, validate and convert them. Money and rates stay strings so
 * they reach PostgreSQL `numeric` without floating-point rounding.
 */

const DECIMAL_RE = /^\d{1,14}(\.\d{1,8})?$/
const clean = (v: unknown) => (typeof v === 'string' ? v.trim().replace(/,/g, '') : v)

const text = (max = 200) =>
  z
    .string()
    .trim()
    .max(max, `Max ${max} characters`)
    .transform(v => (v === '' ? null : v))
const requiredText = (label: string, max = 200) =>
  z.string().trim().min(1, `${label} is required`).max(max, `Max ${max} characters`)

const optionalId = z
  .string()
  .trim()
  .transform(v => (v === '' || v === 'none' ? null : v))
  .refine(v => v === null || z.uuid().safeParse(v).success, 'Invalid selection')
const requiredId = (label: string) =>
  z.string().trim().min(1, `Select ${label}`).pipe(z.uuid({ message: `Select ${label}` }))

const money = (label: string, opts: { allowZero?: boolean } = {}) =>
  z.preprocess(
    clean,
    z
      .string()
      .min(1, `${label} is required`)
      .regex(DECIMAL_RE, 'Enter a valid amount')
      .refine(v => opts.allowZero || Number(v) > 0, `${label} must be greater than 0`),
  )
const optionalMoney = z.preprocess(
  clean,
  z
    .string()
    .regex(DECIMAL_RE, 'Enter a valid amount')
    .or(z.literal(''))
    .transform(v => (v === '' ? null : v)),
)
const optionalRate = z.preprocess(
  clean,
  z
    .string()
    .regex(DECIMAL_RE, 'Enter a valid rate')
    .refine(v => Number(v) > 0, 'Rate must be greater than 0')
    .or(z.literal(''))
    .transform(v => (v === '' ? null : v)),
)
const optionalInt = (min: number, max: number, label: string) =>
  z.preprocess(
    clean,
    z
      .string()
      .regex(/^\d*$/, `${label} must be a whole number`)
      .transform(v => (v === '' ? null : Number(v)))
      .refine(v => v === null || (v >= min && v <= max), `${label} must be between ${min} and ${max}`),
  )
const optionalDate = z
  .string()
  .trim()
  .refine(v => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Invalid date')
  .transform(v => (v === '' ? null : v))
const requiredDate = (label: string) =>
  z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, `${label} is required`)

const currency = z.enum(CURRENCIES, { message: 'Select a currency' })

/** Non-TZS amounts need the actual exchange rate used. */
function requireRate<T extends { currency: string; rate: string | null }>(v: T, ctx: z.RefinementCtx) {
  if (v.currency !== 'TZS' && !v.rate) {
    ctx.addIssue({ code: 'custom', path: ['rate'], message: `Enter the TZS per 1 ${v.currency} rate used` })
  }
}

// ---------------------------------------------------------------------------

export const vehicleSchema = z.object({
  code: text(30),
  source: requiredText('Source', 60),
  make: requiredText('Make', 60),
  model: requiredText('Model', 80),
  variant: text(80),
  year: optionalInt(1950, 2100, 'Year'),
  engine: text(40),
  color: text(40),
  chassis_number: text(60),
  registration_number: text(40),
  mileage: optionalInt(0, 5_000_000, 'Mileage'),
  transmission: text(30),
  fuel_type: text(30),
  purchase_date: optionalDate,
  status: requiredText('Status', 60),
  container_id: optionalId,
  freight_share_pct: z.preprocess(
    clean,
    z
      .string()
      .regex(/^\d{0,3}(\.\d{1,4})?$/, 'Enter a percentage')
      .transform(v => (v === '' ? null : v))
      .refine(v => v === null || (Number(v) >= 0 && Number(v) <= 100), 'Must be between 0 and 100'),
  ),
  location: text(80),
  expected_price_tzs: optionalMoney,
  notes: text(4000),
})
  .superRefine((v, ctx) => {
    if (v.freight_share_pct && !v.container_id)
      ctx.addIssue({ code: 'custom', path: ['freight_share_pct'], message: 'Select a container first' })
  })

export const containerSchema = z
  .object({
    code: text(30),
    shipment_date: optionalDate,
    supplier_id: optionalId,
    shipping_company: text(120),
    container_ref: text(60),
    bl_number: text(60),
    freight_amount: optionalMoney,
    currency: currency.or(z.literal('')).transform(v => v || 'TZS'),
    rate: optionalRate,
    notes: text(4000),
  })
  .superRefine((v, ctx) => {
    if (v.freight_amount) requireRate(v, ctx)
  })

export const purchaseSchema = z
  .object({
    code: text(30),
    vehicle_id: requiredId('a vehicle'),
    purchase_source: text(60),
    purchase_date: optionalDate,
    supplier_id: optionalId,
    seller_text: text(120),
    currency,
    amount: money('Buying price'),
    rate: optionalRate,
    document_ref: text(300),
    notes: text(4000),
  })
  .superRefine(requireRate)

export const expenseSchema = z
  .object({
    code: text(30),
    expense_date: optionalDate,
    vehicle_id: optionalId,
    category_id: requiredId('a category'),
    description: text(300),
    currency,
    amount: money('Amount'),
    rate: optionalRate,
    supplier_id: optionalId,
    payee: text(120),
    receipt_ref: text(300),
    notes: text(4000),
  })
  .superRefine(requireRate)

export const investmentSchema = z
  .object({
    code: text(30),
    txn_date: requiredDate('Date'),
    transfer_ref: text(120),
    amount_pkr: money('Amount sent'),
    bank_charges_pkr: optionalMoney.transform(v => v ?? '0'),
    rate_jpy_per_pkr: optionalRate,
    conversion_charges_jpy: optionalMoney.transform(v => v ?? '0'),
    supplier_id: optionalId,
    exchange_company: text(120),
    notes: text(4000),
  })
  .superRefine((v, ctx) => {
    if (!v.rate_jpy_per_pkr)
      ctx.addIssue({ code: 'custom', path: ['rate_jpy_per_pkr'], message: 'Enter how many Yen you got for 1 Rupee' })
    if (Number(v.bank_charges_pkr) > Number(v.amount_pkr))
      ctx.addIssue({ code: 'custom', path: ['bank_charges_pkr'], message: 'Charges cannot exceed the amount sent' })
  })

export const saleSchema = z
  .object({
    code: text(30),
    vehicle_id: requiredId('a vehicle'),
    buyer_id: optionalId,
    new_buyer_name: text(120),
    new_buyer_phone: text(40),
    sale_date: optionalDate,
    currency,
    price: money('Selling price'),
    rate: optionalRate,
    discount_tzs: optionalMoney.transform(v => v ?? '0'),
    selling_expenses_tzs: optionalMoney.transform(v => v ?? '0'),
    status: z.enum(['reserved', 'completed', 'cancelled']),
    notes: text(4000),
  })
  .superRefine((v, ctx) => {
    requireRate(v, ctx)
    if (!v.buyer_id && !v.new_buyer_name)
      ctx.addIssue({ code: 'custom', path: ['buyer_id'], message: 'Pick a customer or type a new customer name' })
  })

const paymentTypeValues = PAYMENT_TYPES.map(t => t.value) as [string, ...string[]]

export const paymentSchema = z
  .object({
    code: text(40),
    payment_date: requiredDate('Payment date'),
    direction: z.enum(['in', 'out'], { message: 'Select money in or out' }),
    payment_type: z.enum(paymentTypeValues, { message: 'Select a payment type' }),
    related_id: optionalId,
    vehicle_id: optionalId,
    container_id: optionalId,
    supplier_id: optionalId,
    buyer_id: optionalId,
    counterparty: text(120),
    currency,
    amount: money('Amount'),
    rate: optionalRate,
    method: text(40),
    reference: text(120),
    notes: text(4000),
  })
  .superRefine(requireRate)

export const buyerSchema = z.object({
  code: text(30),
  full_name: requiredText('Name', 120),
  phone: text(40),
  email: z
    .string()
    .trim()
    .max(160)
    .refine(v => v === '' || z.email().safeParse(v).success, 'Invalid email')
    .transform(v => (v === '' ? null : v)),
  location: text(120),
  notes: text(4000),
})

export const supplierSchema = z.object({
  code: text(30),
  name: requiredText('Name', 160),
  supplier_type: requiredText('Type', 60),
  country: text(60),
  contact_person: text(120),
  phone: text(40),
  email: z
    .string()
    .trim()
    .max(160)
    .refine(v => v === '' || z.email().safeParse(v).success, 'Invalid email')
    .transform(v => (v === '' ? null : v)),
  address: text(300),
  notes: text(4000),
  is_active: z.boolean().default(true),
})

export const settingsSchema = z.object({
  business_name: requiredText('Business name', 120),
  address: text(300),
  phone: text(60),
  email: text(160),
  timezone: requiredText('Timezone', 60),
  long_in_stock_days: optionalInt(1, 3650, 'Days').transform(v => v ?? 90),
  rate_JPY: optionalRate,
  rate_USD: optionalRate,
  rate_PKR_JPY: optionalRate,
})

export const categorySchema = z.object({
  name: requiredText('Name', 80),
  type: z.enum(['vehicle', 'general']),
})
export const statusSchema = z.object({
  name: requiredText('Name', 60),
  is_in_transit: z.boolean().default(false),
  color: requiredText('Color', 20),
})
export const lookupSchema = z.object({
  kind: z.enum(['vehicle_source', 'payment_method', 'supplier_type', 'purchase_source']),
  value: requiredText('Value', 60),
})

export const loginSchema = z.object({
  email: z.email('Enter a valid email').trim().toLowerCase(),
  password: z.string().min(1, 'Enter your password').max(200),
})
export const setupSchema = z
  .object({
    full_name: requiredText('Name', 120),
    email: z.email('Enter a valid email').trim().toLowerCase(),
    password: z.string().min(10, 'Use at least 10 characters').max(200),
    confirm: z.string(),
  })
  .refine(v => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' })
export const changePasswordSchema = z
  .object({
    current: z.string().max(200),
    password: z.string().min(10, 'Use at least 10 characters').max(200),
    confirm: z.string(),
  })
  .refine(v => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' })

export type VehicleInput = z.input<typeof vehicleSchema>
export type ContainerInput = z.input<typeof containerSchema>
export type PurchaseInput = z.input<typeof purchaseSchema>
export type ExpenseInput = z.input<typeof expenseSchema>
export type InvestmentInput = z.input<typeof investmentSchema>
export type SaleInput = z.input<typeof saleSchema>
export type PaymentInput = z.input<typeof paymentSchema>
export type BuyerInput = z.input<typeof buyerSchema>
export type SupplierInput = z.input<typeof supplierSchema>
export type SettingsInput = z.input<typeof settingsSchema>
