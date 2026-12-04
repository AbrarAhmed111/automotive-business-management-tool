import 'server-only'
import ExcelJS from 'exceljs'
import type { Queryable } from '@/lib/db'

/*
 * Reads the original "Automotive Business Management Tracker" workbook.
 * Data rows start at row 5 (row 4 = headers). Formula/helper columns are
 * ignored — every figure is recalculated by the database.
 */

type Cell = string | null
export type Issue = { sheet: string; row: number; level: 'error' | 'warning'; message: string }

export type Parsed = {
  vehicles: { row: number; code: string; source: Cell; make: string; model: string; year: number | null; engine: Cell; color: Cell; chassis_number: Cell; registration_number: Cell; purchase_date: Cell; status: string; container_code: Cell; freight_share_pct: Cell; notes: Cell }[]
  containers: { row: number; code: string; shipment_date: Cell; shipping_company: Cell; container_ref: Cell; bl_number: Cell; freight_amount: Cell; freight_currency: Cell; rate: Cell; notes: Cell }[]
  purchases: { row: number; code: Cell; vehicle_code: string; purchase_source: Cell; purchase_date: Cell; seller_text: Cell; currency: string; amount: string; rate: Cell; legacy_payment_status: Cell; document_ref: Cell; notes: Cell }[]
  expenses: { row: number; code: Cell; expense_date: Cell; vehicle_code: Cell; category: string; description: Cell; currency: string; amount: string; rate: Cell; legacy_payment_status: Cell; receipt_ref: Cell; notes: Cell }[]
  investments: { row: number; txn_date: Cell; transfer_ref: Cell; amount_pkr: string; bank_charges_pkr: string; rate_jpy_per_pkr: Cell; conversion_charges_jpy: string; exchange_company: Cell; notes: Cell }[]
  sales: { row: number; code: Cell; vehicle_code: string; sale_date: Cell; buyer_name: Cell; buyer_phone: Cell; currency: string; price: string; rate: Cell; status: 'reserved' | 'completed' | 'cancelled'; notes: Cell }[]
  payments: { row: number; code: Cell; payment_date: string; direction: 'in' | 'out'; payment_type: string; vehicle_code: Cell; container_code: Cell; related_code: Cell; counterparty: Cell; currency: string; amount: string; rate: Cell; method: Cell; reference: Cell; notes: Cell }[]
  categories: { name: string; type: 'vehicle' | 'general' }[]
  statuses: string[]
  issues: Issue[]
}

function raw(v: ExcelJS.CellValue): unknown {
  if (v === null || v === undefined) return null
  if (typeof v === 'object') {
    if (v instanceof Date) return v
    if ('result' in v) return raw((v as ExcelJS.CellFormulaValue).result as ExcelJS.CellValue)
    if ('richText' in v) return (v as ExcelJS.CellRichTextValue).richText.map(t => t.text).join('')
    if ('text' in v) return (v as ExcelJS.CellHyperlinkValue).text
    if ('error' in v) return null
    return null
  }
  return v
}

function text(v: ExcelJS.CellValue): Cell {
  const r = raw(v)
  if (r === null || r === undefined) return null
  if (r instanceof Date) return r.toISOString().slice(0, 10)
  const s = String(r).trim()
  return s === '' ? null : s
}

function num(v: ExcelJS.CellValue): string | null {
  const r = raw(v)
  if (r === null || r === undefined || r === '') return null
  if (typeof r === 'number') return Number.isFinite(r) ? String(r) : null
  const s = String(r).replace(/[,\s]/g, '').replace(/^(TZS|JPY|USD|PKR|¥|\$)/i, '')
  return /^-?\d+(\.\d+)?$/.test(s) ? s : null
}

/** Accepts real Excel dates, ISO strings, dd-mm-yy, dd/mm/yyyy. */
function date(v: ExcelJS.CellValue): { value: Cell; note?: string } {
  const r = raw(v)
  if (r === null || r === undefined || r === '') return { value: null }
  if (r instanceof Date) return { value: r.toISOString().slice(0, 10) }
  if (typeof r === 'number') {
    const d = new Date(Math.round((r - 25569) * 86400 * 1000))
    return { value: d.toISOString().slice(0, 10) }
  }
  const s = String(r).trim()
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return { value: `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` }
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/)
  if (m) {
    const year = m[3].length === 2 ? `20${m[3]}` : m[3]
    const iso = `${year}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
    return { value: iso, note: `Date "${s}" read as day-month-year (${iso})` }
  }
  return { value: null, note: `Could not read date "${s}"` }
}

const CURRENCIES = ['TZS', 'JPY', 'USD', 'PKR']
const cur = (v: Cell) => (v && CURRENCIES.includes(v.toUpperCase()) ? v.toUpperCase() : null)
const PAYMENT_TYPES: Record<string, string> = {
  'vehicle purchase': 'vehicle_purchase',
  'container freight': 'container_freight',
  'vehicle expense': 'vehicle_expense',
  'general business expense': 'general_expense',
  'customer sale': 'customer_sale',
  other: 'other',
}

export async function parseWorkbook(buffer: ArrayBuffer): Promise<Parsed> {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(buffer)
  const out: Parsed = { vehicles: [], containers: [], purchases: [], expenses: [], investments: [], sales: [], payments: [], categories: [], statuses: [], issues: [] }
  const issue = (sheet: string, row: number, level: Issue['level'], message: string) => out.issues.push({ sheet, row, level, message })
  const sheet = (name: string) => wb.worksheets.find(w => w.name.trim().toLowerCase() === name.toLowerCase())
  const rows = (ws: ExcelJS.Worksheet | undefined, fn: (r: ExcelJS.Row, n: number) => void) => {
    if (!ws) return
    for (let n = 5; n <= ws.rowCount; n++) fn(ws.getRow(n), n)
  }
  const c = (r: ExcelJS.Row, col: string) => r.getCell(col).value

  if (!sheet('Vehicles')) throw new Error('This does not look like the tracker workbook — no "Vehicles" sheet found.')

  // Lists ---------------------------------------------------------------
  const lists = sheet('Lists')
  if (lists) {
    for (let n = 2; n <= lists.rowCount; n++) {
      const name = text(lists.getRow(n).getCell('D').value)
      const type = text(lists.getRow(n).getCell('E').value)
      if (name) out.categories.push({ name, type: type?.toLowerCase() === 'general' ? 'general' : 'vehicle' })
      const st = text(lists.getRow(n).getCell('C').value)
      if (st) out.statuses.push(st)
    }
  }

  // Containers ------------------------------------------------------------
  rows(sheet('Containers & Shipments'), (r, n) => {
    const code = text(c(r, 'A'))
    const amount = num(c(r, 'F'))
    if (!code) {
      if (amount) issue('Containers', n, 'error', 'Freight entered without a Container ID — skipped')
      return
    }
    const d = date(c(r, 'B'))
    if (d.note) issue('Containers', n, 'warning', d.note)
    const currency = cur(text(c(r, 'G')))
    const rate = num(c(r, 'H'))
    if (amount && currency && currency !== 'TZS' && !rate) issue('Containers', n, 'warning', `${code}: no exchange rate — freight will show as "rate missing" until you add it`)
    out.containers.push({
      row: n, code, shipment_date: d.value, shipping_company: text(c(r, 'C')), container_ref: text(c(r, 'D')), bl_number: text(c(r, 'E')),
      freight_amount: amount, freight_currency: currency ?? (amount ? 'TZS' : null), rate, notes: text(c(r, 'W')),
    })
  })

  // Vehicles --------------------------------------------------------------
  rows(sheet('Vehicles'), (r, n) => {
    const code = text(c(r, 'A'))
    const make = text(c(r, 'C'))
    if (!code) {
      if (make) issue('Vehicles', n, 'error', 'Vehicle without a Vehicle ID — skipped')
      return
    }
    const d = date(c(r, 'J'))
    if (d.note) issue('Vehicles', n, 'warning', d.note)
    let share = num(c(r, 'M'))
    if (share && Number(share) > 0 && Number(share) <= 1) share = String(Number(share) * 100)
    const yearStr = num(c(r, 'E'))
    out.vehicles.push({
      row: n, code, source: text(c(r, 'B')), make: make ?? 'Unknown', model: text(c(r, 'D')) ?? 'Unknown',
      year: yearStr ? Math.round(Number(yearStr)) : null, engine: text(c(r, 'F')), color: text(c(r, 'G')),
      chassis_number: text(c(r, 'H')), registration_number: text(c(r, 'I')), purchase_date: d.value,
      status: text(c(r, 'K')) ?? 'Purchased', container_code: text(c(r, 'L')), freight_share_pct: share && Number(share) > 0 ? share : null,
      notes: text(c(r, 'N')),
    })
    if (!make) issue('Vehicles', n, 'warning', `${code}: make missing — imported as "Unknown"`)
  })

  // Purchases -------------------------------------------------------------
  rows(sheet('Purchases'), (r, n) => {
    const vehicle = text(c(r, 'B'))
    const amount = num(c(r, 'G'))
    const code = text(c(r, 'A'))
    if (!vehicle && !amount) return
    if (!vehicle) return issue('Purchases', n, 'error', `${code ?? 'Row'}: no Vehicle ID — skipped`)
    if (!amount) return issue('Purchases', n, 'warning', `${vehicle}: no buying price — skipped (add the purchase in the app)`)
    const currency = cur(text(c(r, 'F'))) ?? 'JPY'
    const rate = num(c(r, 'H'))
    if (currency !== 'TZS' && !rate) issue('Purchases', n, 'warning', `${vehicle}: no exchange rate — add it after import (shown in Needs attention)`)
    const d = date(c(r, 'D'))
    if (d.note) issue('Purchases', n, 'warning', d.note)
    out.purchases.push({
      row: n, code, vehicle_code: vehicle, purchase_source: text(c(r, 'C')), purchase_date: d.value, seller_text: text(c(r, 'E')),
      currency, amount, rate: currency === 'TZS' ? null : rate, legacy_payment_status: text(c(r, 'J')), document_ref: text(c(r, 'K')), notes: text(c(r, 'L')),
    })
  })

  // Expenses --------------------------------------------------------------
  rows(sheet('Individual Expenses'), (r, n) => {
    const amount = num(c(r, 'H'))
    if (!amount) return
    const category = text(c(r, 'E'))
    if (!category) return issue('Expenses', n, 'error', 'No expense category — skipped')
    const currency = cur(text(c(r, 'G'))) ?? 'TZS'
    const rate = num(c(r, 'I'))
    if (currency !== 'TZS' && !rate) issue('Expenses', n, 'warning', 'No exchange rate — add it after import')
    const d = date(c(r, 'B'))
    if (d.note) issue('Expenses', n, 'warning', d.note)
    out.expenses.push({
      row: n, code: text(c(r, 'A')), expense_date: d.value, vehicle_code: text(c(r, 'C')), category, description: text(c(r, 'F')),
      currency, amount, rate: currency === 'TZS' ? null : rate, legacy_payment_status: text(c(r, 'K')), receipt_ref: text(c(r, 'L')), notes: text(c(r, 'M')),
    })
  })

  // Investments -------------------------------------------------------------
  rows(sheet('Investment & Currency Exchange'), (r, n) => {
    const amount = num(c(r, 'C'))
    const d = date(c(r, 'A'))
    if (!amount) {
      if (d.value || text(c(r, 'B'))) issue('Investments', n, 'warning', `Transfer on ${d.value ?? '?'} has no amount — skipped`)
      return
    }
    const rate = num(c(r, 'F'))
    if (!rate) issue('Investments', n, 'warning', 'No JPY-per-PKR rate — add it after import')
    out.investments.push({
      row: n, txn_date: d.value, transfer_ref: text(c(r, 'B')), amount_pkr: amount, bank_charges_pkr: num(c(r, 'D')) ?? '0',
      rate_jpy_per_pkr: rate, conversion_charges_jpy: num(c(r, 'H')) ?? '0', exchange_company: text(c(r, 'K')), notes: text(c(r, 'L')),
    })
  })

  // Sales -------------------------------------------------------------------
  rows(sheet('Sales'), (r, n) => {
    const vehicle = text(c(r, 'B'))
    const price = num(c(r, 'G'))
    if (!vehicle && !price) return
    if (!vehicle || !price) return issue('Sales', n, 'error', 'Sale without vehicle or price — skipped')
    const st = (text(c(r, 'J')) ?? '').toLowerCase()
    const status = st === 'reserved' ? 'reserved' : st === 'cancelled' ? 'cancelled' : 'completed'
    const currency = cur(text(c(r, 'F'))) ?? 'TZS'
    const d = date(c(r, 'C'))
    out.sales.push({
      row: n, code: text(c(r, 'A')), vehicle_code: vehicle, sale_date: d.value, buyer_name: text(c(r, 'D')), buyer_phone: text(c(r, 'E')),
      currency, price, rate: currency === 'TZS' ? null : num(c(r, 'H')), status, notes: text(c(r, 'K')),
    })
  })

  // Payments ----------------------------------------------------------------
  rows(sheet('Payments'), (r, n) => {
    const amount = num(c(r, 'J'))
    if (!amount) return
    const d = date(c(r, 'B'))
    if (!d.value) return issue('Payments', n, 'error', 'Payment without a date — skipped')
    const dir = (text(c(r, 'C')) ?? '').toLowerCase().includes('in') ? 'in' : 'out'
    const type = PAYMENT_TYPES[(text(c(r, 'D')) ?? '').toLowerCase()] ?? 'other'
    const currency = cur(text(c(r, 'I'))) ?? 'TZS'
    out.payments.push({
      row: n, code: text(c(r, 'A')), payment_date: d.value, direction: dir, payment_type: type, vehicle_code: text(c(r, 'E')),
      container_code: text(c(r, 'F')), related_code: text(c(r, 'G')), counterparty: text(c(r, 'H')), currency, amount,
      rate: currency === 'TZS' ? null : num(c(r, 'K')), method: text(c(r, 'M')), reference: text(c(r, 'N')), notes: text(c(r, 'O')),
    })
  })

  // Cross-checks
  const vehicleCodes = new Set(out.vehicles.map(v => v.code))
  const containerCodes = new Set(out.containers.map(c => c.code))
  for (const v of out.vehicles) if (v.container_code && !containerCodes.has(v.container_code)) issue('Vehicles', v.row, 'warning', `${v.code}: container ${v.container_code} not found in Containers sheet`)
  for (const p of out.purchases) if (!vehicleCodes.has(p.vehicle_code)) issue('Purchases', p.row, 'warning', `Vehicle ${p.vehicle_code} not in Vehicles sheet (will link if it already exists in the app)`)
  const dupes = out.vehicles.map(v => v.code).filter((c, i, a) => a.indexOf(c) !== i)
  for (const d of new Set(dupes)) issue('Vehicles', 0, 'error', `Duplicate Vehicle ID ${d} — only the first is imported`)
  return out
}

/** What to do with workbook rows that are already in the app. */
export type DuplicateMode = 'skip' | 'update' | 'both'
export const DUPLICATE_MODES: DuplicateMode[] = ['skip', 'update', 'both']

export type ImportSummary = Record<string, { created: number; updated: number; skipped: number }>

export type Entity = 'Containers' | 'Vehicles' | 'Purchases' | 'Expenses' | 'Investments' | 'Sales' | 'Payments'
/** For each sheet: index of the parsed row -> id of the matching record already in the app. */
export type Duplicates = Record<Entity, Map<number, string>>

const num_ = (v: unknown) => (v === null || v === undefined || v === '' ? '' : String(Number(v)))
const str_ = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim().toLowerCase())
const key = (...parts: string[]) => parts.join('|')

/**
 * Finds workbook rows that are already in the app. A row matches on its ID (Vehicle ID, Purchase ID, ...);
 * a row without an ID matches a record with the same key values (same car, date, amount and currency).
 * Reads each table once, so it stays fast through the Supabase API.
 */
export async function findDuplicates(q: Queryable, p: Parsed): Promise<Duplicates> {
  const out: Duplicates = {
    Containers: new Map(), Vehicles: new Map(), Purchases: new Map(), Expenses: new Map(),
    Investments: new Map(), Sales: new Map(), Payments: new Map(),
  }
  const codes = async (table: string) => new Map((await q.query<{ id: string; code: string }>(`select id, code from ${table}`)).map(r => [r.code, r.id]))
  const match = <T>(entity: Entity, rows: T[], code: (r: T) => string | null, byCode: Map<string, string>, fp?: (r: T) => string, byFp?: Map<string, string>) =>
    rows.forEach((r, i) => {
      const c = code(r)
      const id = c ? byCode.get(c) : fp && byFp ? byFp.get(fp(r)) : undefined
      if (id) out[entity].set(i, id)
    })

  if (p.containers.length) match('Containers', p.containers, r => r.code, await codes('containers'))
  if (p.vehicles.length) match('Vehicles', p.vehicles, r => r.code, await codes('vehicles'))

  if (p.purchases.length) {
    const rows = await q.query<{ id: string; vcode: string; amount: string; currency: string }>(
      `select p.id, v.code as vcode, p.amount, p.currency from vehicle_purchases p join vehicles v on v.id = p.vehicle_id where p.archived_at is null`,
    )
    const fp = new Map(rows.map(r => [key(r.vcode, num_(r.amount), r.currency), r.id]))
    match('Purchases', p.purchases, r => r.code, await codes('vehicle_purchases'), r => key(r.vehicle_code, num_(r.amount), r.currency), fp)
  }

  if (p.expenses.length) {
    const rows = await q.query<{ id: string; expense_date: string | null; vcode: string | null; category: string; amount: string; currency: string }>(
      `select e.id, e.expense_date, v.code as vcode, c.name as category, e.amount, e.currency
         from expenses e join expense_categories c on c.id = e.category_id left join vehicles v on v.id = e.vehicle_id
        where e.archived_at is null`,
    )
    const fp = new Map(rows.map(r => [key(r.expense_date ?? '', r.vcode ?? '', str_(r.category), num_(r.amount), r.currency), r.id]))
    match('Expenses', p.expenses, r => r.code, await codes('expenses'), r => key(r.expense_date ?? '', r.vehicle_code ?? '', str_(r.category), num_(r.amount), r.currency), fp)
  }

  if (p.investments.length) {
    const rows = await q.query<{ id: string; txn_date: string | null; amount_pkr: string; transfer_ref: string | null }>(
      `select id, txn_date, amount_pkr, transfer_ref from investments where archived_at is null`,
    )
    const fp = new Map(rows.map(r => [key(r.txn_date ?? '', num_(r.amount_pkr), str_(r.transfer_ref)), r.id]))
    match('Investments', p.investments, () => null, new Map(), r => key(r.txn_date ?? '', num_(r.amount_pkr), str_(r.transfer_ref)), fp)
  }

  if (p.sales.length) {
    const rows = await q.query<{ id: string; vcode: string; price: string }>(
      `select s.id, v.code as vcode, s.price from sales s join vehicles v on v.id = s.vehicle_id where s.archived_at is null and s.status <> 'cancelled'`,
    )
    const fp = new Map(rows.map(r => [key(r.vcode, num_(r.price)), r.id]))
    match('Sales', p.sales, r => r.code, await codes('sales'), r => key(r.vehicle_code, num_(r.price)), fp)
  }

  if (p.payments.length) {
    const rows = await q.query<{ id: string; payment_date: string; direction: string; vcode: string | null; amount: string; currency: string }>(
      `select p.id, p.payment_date, p.direction, v.code as vcode, p.amount, p.currency
         from payments p left join vehicles v on v.id = p.vehicle_id where p.archived_at is null`,
    )
    const fp = new Map(rows.map(r => [key(r.payment_date, r.direction, r.vcode ?? '', num_(r.amount), r.currency), r.id]))
    match('Payments', p.payments, r => r.code, await codes('payments'), r => key(r.payment_date, r.direction, r.vehicle_code ?? '', num_(r.amount), r.currency), fp)
  }
  return out
}

/** Rows per sheet, and how many of them are already in the app. */
export function duplicateCounts(p: Parsed, d: Duplicates): { entity: Entity; total: number; existing: number }[] {
  const totals: Record<Entity, number> = {
    Containers: p.containers.length, Vehicles: p.vehicles.length, Purchases: p.purchases.length, Expenses: p.expenses.length,
    Investments: p.investments.length, Sales: p.sales.length, Payments: p.payments.length,
  }
  return (Object.keys(totals) as Entity[]).filter(e => totals[e] > 0).map(e => ({ entity: e, total: totals[e], existing: d[e].size }))
}

/**
 * Inserts parsed data in one transaction. Rows already in the app (see findDuplicates) are skipped,
 * updated from the workbook, or saved again as new records with new IDs, as `mode` says.
 * When updating, an empty cell keeps the value already in the app.
 */
export async function applyImport(q: Queryable, p: Parsed, mode: DuplicateMode = 'skip'): Promise<ImportSummary> {
  const dup = await findDuplicates(q, p)
  const sum: ImportSummary = {}
  const bump = (k: string, what: 'created' | 'updated' | 'skipped') => {
    sum[k] ??= { created: 0, updated: 0, skipped: 0 }
    sum[k][what]++
  }
  /** Existing record for this row, unless the row is to be saved as a new record. */
  const existing = (entity: Entity, i: number) => (mode === 'both' ? undefined : dup[entity].get(i))
  /** The ID to save a new row under: in "save both" mode a taken ID is left empty, so a new one is generated. */
  const newCode = (entity: Entity, i: number, code: string | null) => (mode === 'both' && dup[entity].has(i) ? null : code)

  // Lists
  for (const cat of p.categories) {
    await q.query(`insert into expense_categories (name, type, sort) values ($1, $2, 500) on conflict (name) do nothing`, [cat.name, cat.type])
  }
  const statuses = new Set([...p.statuses, ...p.vehicles.map(v => v.status)])
  for (const s of statuses) {
    await q.query(`insert into vehicle_statuses (name, sort, color) values ($1, (select coalesce(max(sort) filter (where sort < 99),0)+1 from vehicle_statuses), 'teal') on conflict (name) do nothing`, [s])
  }
  for (const v of p.vehicles) if (v.source) await q.query(`insert into lookups (kind, value, sort) values ('vehicle_source', $1, 50) on conflict do nothing`, [v.source])

  // Containers
  const containerId = new Map<string, string>()
  for (const [i, c] of p.containers.entries()) {
    const ex = existing('Containers', i)
    if (ex) {
      containerId.set(c.code, ex)
      if (mode === 'update') {
        await q.query(
          `update containers set shipment_date = coalesce($2, shipment_date), shipping_company = coalesce($3, shipping_company),
             container_ref = coalesce($4, container_ref), bl_number = coalesce($5, bl_number), freight_amount = coalesce($6, freight_amount),
             freight_currency = coalesce($7, freight_currency), rate = coalesce($8, rate), notes = coalesce($9, notes)
           where id = $1`,
          [ex, c.shipment_date, c.shipping_company, c.container_ref, c.bl_number, c.freight_amount, c.freight_currency, c.rate, c.notes],
        )
      }
      bump('Containers', mode === 'update' ? 'updated' : 'skipped')
      continue
    }
    const [row] = await q.query<{ id: string }>(
      `insert into containers (code, shipment_date, shipping_company, container_ref, bl_number, freight_amount, freight_currency, rate, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [newCode('Containers', i, c.code), c.shipment_date, c.shipping_company, c.container_ref, c.bl_number, c.freight_amount, c.freight_currency, c.rate, c.notes],
    )
    containerId.set(c.code, row.id)
    bump('Containers', 'created')
  }
  const cid = async (code: string | null) => {
    if (!code) return null
    if (containerId.has(code)) return containerId.get(code)!
    const [r] = await q.query<{ id: string }>(`select id from containers where code = $1`, [code])
    if (r) containerId.set(code, r.id)
    return r?.id ?? null
  }

  // Vehicles
  const vehicleId = new Map<string, string>()
  for (const [i, v] of p.vehicles.entries()) {
    if (vehicleId.has(v.code)) continue // duplicate Vehicle ID inside the file: first one wins
    const container = await cid(v.container_code)
    const ex = existing('Vehicles', i)
    if (ex) {
      vehicleId.set(v.code, ex)
      if (mode === 'update') {
        // Status of sold/reserved cars is kept: the Sales sheet decides those.
        await q.query(
          `update vehicles set source = coalesce($2, source), make = coalesce($3, make), model = coalesce($4, model), year = coalesce($5, year),
             engine = coalesce($6, engine), color = coalesce($7, color), chassis_number = coalesce($8, chassis_number),
             registration_number = coalesce($9, registration_number), purchase_date = coalesce($10, purchase_date),
             status = case when status in ('Sold', 'Reserved') then status else $11 end,
             container_id = coalesce($12, container_id), freight_share_pct = coalesce($13, freight_share_pct), notes = coalesce($14, notes)
           where id = $1`,
          [ex, v.source, v.make === 'Unknown' ? null : v.make, v.model === 'Unknown' ? null : v.model, v.year, v.engine, v.color, v.chassis_number,
            v.registration_number, v.purchase_date, v.status, container, container ? v.freight_share_pct : null, v.notes],
        )
      }
      bump('Vehicles', mode === 'update' ? 'updated' : 'skipped')
      continue
    }
    const [row] = await q.query<{ id: string }>(
      `insert into vehicles (code, source, make, model, year, engine, color, chassis_number, registration_number, purchase_date, status, container_id, freight_share_pct, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`,
      [newCode('Vehicles', i, v.code), v.source ?? 'Japan Import', v.make, v.model, v.year, v.engine, v.color, v.chassis_number, v.registration_number, v.purchase_date, v.status, container, container ? v.freight_share_pct : null, v.notes],
    )
    vehicleId.set(v.code, row.id)
    bump('Vehicles', 'created')
  }
  const vid = async (code: string | null) => {
    if (!code) return null
    if (vehicleId.has(code)) return vehicleId.get(code)!
    const [r] = await q.query<{ id: string }>(`select id from vehicles where code = $1 and archived_at is null`, [code])
    if (r) vehicleId.set(code, r.id)
    return r?.id ?? null
  }

  // Purchases
  const purchaseId = new Map<string, string>()
  for (const [i, pu] of p.purchases.entries()) {
    const ex = existing('Purchases', i)
    if (ex) {
      if (pu.code) purchaseId.set(pu.code, ex)
      if (mode === 'update') {
        await q.query(
          `update vehicle_purchases set purchase_source = coalesce($2, purchase_source), purchase_date = coalesce($3, purchase_date),
             seller_text = coalesce($4, seller_text), currency = $5, amount = $6, rate = coalesce($7, rate),
             legacy_payment_status = coalesce($8, legacy_payment_status), document_ref = coalesce($9, document_ref), notes = coalesce($10, notes)
           where id = $1`,
          [ex, pu.purchase_source, pu.purchase_date, pu.seller_text, pu.currency, pu.amount, pu.currency === 'TZS' ? null : pu.rate, pu.legacy_payment_status, pu.document_ref, pu.notes],
        )
      }
      bump('Purchases', mode === 'update' ? 'updated' : 'skipped')
      continue
    }
    const v = await vid(pu.vehicle_code)
    if (!v) {
      bump('Purchases', 'skipped')
      continue
    }
    const [row] = await q.query<{ id: string; code: string }>(
      `insert into vehicle_purchases (code, vehicle_id, purchase_source, purchase_date, seller_text, currency, amount, rate, legacy_payment_status, document_ref, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id, code`,
      [newCode('Purchases', i, pu.code), v, pu.purchase_source, pu.purchase_date, pu.seller_text, pu.currency, pu.amount, pu.rate, pu.legacy_payment_status, pu.document_ref, pu.notes],
    )
    purchaseId.set(pu.code ?? row.code, row.id)
    bump('Purchases', 'created')
  }

  // Expenses
  const expenseId = new Map<string, string>()
  const categoryId = async (name: string, vehicle: boolean) => {
    const [cat] = await q.query<{ id: string }>(`select id from expense_categories where lower(name) = lower($1)`, [name])
    return cat?.id ?? (await q.query<{ id: string }>(`insert into expense_categories (name, type, sort) values ($1, $2, 500) returning id`, [name, vehicle ? 'vehicle' : 'general']))[0].id
  }
  for (const [i, e] of p.expenses.entries()) {
    const ex = existing('Expenses', i)
    if (ex) {
      if (e.code) expenseId.set(e.code, ex)
      if (mode === 'update') {
        await q.query(
          `update expenses set expense_date = coalesce($2, expense_date), vehicle_id = coalesce($3, vehicle_id), category_id = $4,
             description = coalesce($5, description), currency = $6, amount = $7, rate = coalesce($8, rate),
             legacy_payment_status = coalesce($9, legacy_payment_status), receipt_ref = coalesce($10, receipt_ref), notes = coalesce($11, notes)
           where id = $1`,
          [ex, e.expense_date, await vid(e.vehicle_code), await categoryId(e.category, !!e.vehicle_code), e.description, e.currency, e.amount,
            e.currency === 'TZS' ? null : e.rate, e.legacy_payment_status, e.receipt_ref, e.notes],
        )
      }
      bump('Expenses', mode === 'update' ? 'updated' : 'skipped')
      continue
    }
    const [row] = await q.query<{ id: string; code: string }>(
      `insert into expenses (code, expense_date, vehicle_id, category_id, description, currency, amount, rate, legacy_payment_status, receipt_ref, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id, code`,
      [newCode('Expenses', i, e.code), e.expense_date, await vid(e.vehicle_code), await categoryId(e.category, !!e.vehicle_code), e.description, e.currency, e.amount, e.rate, e.legacy_payment_status, e.receipt_ref, e.notes],
    )
    expenseId.set(e.code ?? row.code, row.id)
    bump('Expenses', 'created')
  }

  // Investments (no ID in the workbook: matched on date, amount and reference)
  for (const [i, inv] of p.investments.entries()) {
    const ex = existing('Investments', i)
    if (ex) {
      if (mode === 'update') {
        await q.query(
          `update investments set bank_charges_pkr = $2, rate_jpy_per_pkr = coalesce($3, rate_jpy_per_pkr), conversion_charges_jpy = $4,
             exchange_company = coalesce($5, exchange_company), notes = coalesce($6, notes)
           where id = $1`,
          [ex, inv.bank_charges_pkr, inv.rate_jpy_per_pkr, inv.conversion_charges_jpy, inv.exchange_company, inv.notes],
        )
      }
      bump('Investments', mode === 'update' ? 'updated' : 'skipped')
      continue
    }
    await q.query(
      `insert into investments (txn_date, transfer_ref, amount_pkr, bank_charges_pkr, rate_jpy_per_pkr, conversion_charges_jpy, exchange_company, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [inv.txn_date, inv.transfer_ref, inv.amount_pkr, inv.bank_charges_pkr, inv.rate_jpy_per_pkr, inv.conversion_charges_jpy, inv.exchange_company, inv.notes],
    )
    bump('Investments', 'created')
  }

  // Sales
  const saleId = new Map<string, string>()
  const buyerId = async (name: string | null, phone: string | null) => {
    if (!name) return null
    const [b] = await q.query<{ id: string }>(`select id from buyers where lower(full_name) = lower($1) and coalesce(phone,'') = coalesce($2,'') and archived_at is null`, [name, phone])
    return b?.id ?? (await q.query<{ id: string }>(`insert into buyers (full_name, phone) values ($1, $2) returning id`, [name, phone]))[0].id
  }
  const vehicleStatusFor = (status: string, previous: string | null) =>
    status === 'completed' ? 'Sold' : status === 'reserved' ? 'Reserved' : previous || 'Ready for Sale'
  for (const [i, s] of p.sales.entries()) {
    const ex = existing('Sales', i)
    if (ex) {
      if (s.code) saleId.set(s.code, ex)
      if (mode !== 'update') {
        bump('Sales', 'skipped')
        continue
      }
      const [old] = await q.query<{ vehicle_id: string; status: string; previous_vehicle_status: string | null }>(
        `select vehicle_id, status, previous_vehicle_status from sales where id = $1`,
        [ex],
      )
      // Re-opening a cancelled sale is not possible while the car has another active sale.
      const blocked =
        old.status === 'cancelled' && s.status !== 'cancelled' &&
        (await q.query(`select 1 from sales where vehicle_id = $1 and id <> $2 and status in ('reserved','completed') and archived_at is null`, [old.vehicle_id, ex])).length > 0
      await q.query(
        `update sales set buyer_id = coalesce($2, buyer_id), sale_date = coalesce($3, sale_date), currency = $4, price = $5,
           rate = coalesce($6, rate), status = $7, notes = coalesce($8, notes)
         where id = $1`,
        [ex, await buyerId(s.buyer_name, s.buyer_phone), s.sale_date, s.currency, s.price, s.rate, blocked ? old.status : s.status, s.notes],
      )
      if (!blocked && old.status !== s.status) {
        await q.query(`update vehicles set status = $2 where id = $1`, [old.vehicle_id, vehicleStatusFor(s.status, old.previous_vehicle_status)])
      }
      bump('Sales', 'updated')
      continue
    }
    const v = await vid(s.vehicle_code)
    if (!v) {
      bump('Sales', 'skipped')
      continue
    }
    const active = s.status !== 'cancelled' ? await q.query(`select 1 from sales where vehicle_id = $1 and status in ('reserved','completed') and archived_at is null`, [v]) : []
    if (active.length) {
      bump('Sales', 'skipped')
      continue
    }
    const [vehicle] = await q.query<{ status: string }>(`select status from vehicles where id = $1`, [v])
    const previous = ['Sold', 'Reserved'].includes(vehicle.status) ? 'Ready for Sale' : vehicle.status
    const [row] = await q.query<{ id: string; code: string }>(
      `insert into sales (code, vehicle_id, buyer_id, sale_date, currency, price, rate, status, notes, previous_vehicle_status)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id, code`,
      [newCode('Sales', i, s.code), v, await buyerId(s.buyer_name, s.buyer_phone), s.sale_date, s.currency, s.price, s.rate, s.status, s.notes, previous],
    )
    if (s.status !== 'cancelled') await q.query(`update vehicles set status = $2 where id = $1`, [v, vehicleStatusFor(s.status, previous)])
    saleId.set(s.code ?? row.code, row.id)
    bump('Sales', 'created')
  }

  // Payments
  for (const [i, pm] of p.payments.entries()) {
    const ex = existing('Payments', i)
    if (ex && mode !== 'update') {
      bump('Payments', 'skipped')
      continue
    }
    const v = await vid(pm.vehicle_code)
    const c = await cid(pm.container_code)
    let relatedType: string | null = null
    let relatedId: string | null = null
    const rc = pm.related_code
    if (rc && purchaseId.has(rc)) [relatedType, relatedId] = ['purchase', purchaseId.get(rc)!]
    else if (rc && expenseId.has(rc)) [relatedType, relatedId] = ['expense', expenseId.get(rc)!]
    else if (rc && saleId.has(rc)) [relatedType, relatedId] = ['sale', saleId.get(rc)!]
    else if (pm.payment_type === 'container_freight' && c) [relatedType, relatedId] = ['container', c]
    else if (pm.payment_type === 'customer_sale' && v) {
      const [s] = await q.query<{ id: string }>(`select id from sales where vehicle_id = $1 and status <> 'cancelled' and archived_at is null order by created_at desc limit 1`, [v])
      if (s) [relatedType, relatedId] = ['sale', s.id]
    } else if (pm.payment_type === 'vehicle_purchase' && v) {
      const ps = await q.query<{ id: string }>(`select id from vehicle_purchases where vehicle_id = $1 and archived_at is null`, [v])
      if (ps.length === 1) [relatedType, relatedId] = ['purchase', ps[0].id]
    }
    if (ex) {
      await q.query(
        `update payments set payment_date = $2, direction = $3, payment_type = $4, vehicle_id = coalesce($5, vehicle_id),
           container_id = coalesce($6, container_id), related_type = coalesce($7, related_type), related_id = coalesce($8, related_id),
           counterparty = coalesce($9, counterparty), currency = $10, amount = $11, rate = coalesce($12, rate),
           method = coalesce($13, method), reference = coalesce($14, reference), notes = coalesce($15, notes)
         where id = $1`,
        [ex, pm.payment_date, pm.direction, pm.payment_type, v, c, relatedType, relatedId, pm.counterparty, pm.currency, pm.amount, pm.rate, pm.method, pm.reference, pm.notes],
      )
      bump('Payments', 'updated')
      continue
    }
    await q.query(
      `insert into payments (code, payment_date, direction, payment_type, vehicle_id, container_id, related_type, related_id, counterparty, currency, amount, rate, method, reference, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [newCode('Payments', i, pm.code), pm.payment_date, pm.direction, pm.payment_type, v, c, relatedType, relatedId, pm.counterparty, pm.currency, pm.amount, pm.rate, pm.method, pm.reference, pm.notes],
    )
    bump('Payments', 'created')
  }

  // Keep code counters ahead of imported codes so new codes never collide. Only an optimisation:
  // app_next_code() already skips codes that exist. Through the Supabase API the owner may not
  // write counters directly (permission 42501), which is fine to skip.
  for (const [prefix, table] of [['VEH', 'vehicles'], ['CONT', 'containers'], ['PUR', 'vehicle_purchases'], ['EXP', 'expenses'], ['SAL', 'sales'], ['PAY', 'payments']] as const) {
    await q.query(
      `insert into code_counters (prefix, last_value)
       select $1, coalesce(max((regexp_match(code, '^' || $1 || '-(\\d+)$'))[1]::int), 0) from ${table}
       on conflict (prefix) do update set last_value = greatest(code_counters.last_value, excluded.last_value)`,
      [prefix],
    ).catch((err: { code?: string }) => {
      if (err?.code !== '42501') throw err
    })
  }
  return sum
}
