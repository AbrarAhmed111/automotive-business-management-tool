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

export type ImportSummary = Record<string, { created: number; skipped: number }>

/** Inserts parsed data in one transaction. Existing codes are skipped, so re-running is safe. */
export async function applyImport(q: Queryable, p: Parsed): Promise<ImportSummary> {
  const sum: ImportSummary = {}
  const bump = (k: string, created: boolean) => {
    sum[k] ??= { created: 0, skipped: 0 }
    if (created) sum[k].created++
    else sum[k].skipped++
  }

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
  for (const c of p.containers) {
    const [ex] = await q.query<{ id: string }>(`select id from containers where code = $1`, [c.code])
    if (ex) {
      containerId.set(c.code, ex.id)
      bump('Containers', false)
      continue
    }
    const [row] = await q.query<{ id: string }>(
      `insert into containers (code, shipment_date, shipping_company, container_ref, bl_number, freight_amount, freight_currency, rate, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [c.code, c.shipment_date, c.shipping_company, c.container_ref, c.bl_number, c.freight_amount, c.freight_currency, c.rate, c.notes],
    )
    containerId.set(c.code, row.id)
    bump('Containers', true)
  }

  // Vehicles
  const vehicleId = new Map<string, string>()
  const seen = new Set<string>()
  for (const v of p.vehicles) {
    if (seen.has(v.code)) continue
    seen.add(v.code)
    const [ex] = await q.query<{ id: string }>(`select id from vehicles where code = $1`, [v.code])
    if (ex) {
      vehicleId.set(v.code, ex.id)
      bump('Vehicles', false)
      continue
    }
    const cid = v.container_code ? (containerId.get(v.container_code) ?? (await q.query<{ id: string }>(`select id from containers where code = $1`, [v.container_code]))[0]?.id ?? null) : null
    const [row] = await q.query<{ id: string }>(
      `insert into vehicles (code, source, make, model, year, engine, color, chassis_number, registration_number, purchase_date, status, container_id, freight_share_pct, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`,
      [v.code, v.source ?? 'Japan Import', v.make, v.model, v.year, v.engine, v.color, v.chassis_number, v.registration_number, v.purchase_date, v.status, cid, cid ? v.freight_share_pct : null, v.notes],
    )
    vehicleId.set(v.code, row.id)
    bump('Vehicles', true)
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
  for (const pu of p.purchases) {
    if (pu.code) {
      const [ex] = await q.query<{ id: string }>(`select id from vehicle_purchases where code = $1`, [pu.code])
      if (ex) {
        purchaseId.set(pu.code, ex.id)
        bump('Purchases', false)
        continue
      }
    }
    const v = await vid(pu.vehicle_code)
    if (!v) {
      bump('Purchases', false)
      continue
    }
    const [row] = await q.query<{ id: string; code: string }>(
      `insert into vehicle_purchases (code, vehicle_id, purchase_source, purchase_date, seller_text, currency, amount, rate, legacy_payment_status, document_ref, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id, code`,
      [pu.code, v, pu.purchase_source, pu.purchase_date, pu.seller_text, pu.currency, pu.amount, pu.rate, pu.legacy_payment_status, pu.document_ref, pu.notes],
    )
    purchaseId.set(row.code, row.id)
    bump('Purchases', true)
  }

  // Expenses
  const expenseId = new Map<string, string>()
  for (const e of p.expenses) {
    if (e.code) {
      const [ex] = await q.query<{ id: string }>(`select id from expenses where code = $1`, [e.code])
      if (ex) {
        expenseId.set(e.code, ex.id)
        bump('Expenses', false)
        continue
      }
    }
    let [cat] = await q.query<{ id: string }>(`select id from expense_categories where lower(name) = lower($1)`, [e.category])
    if (!cat) [cat] = await q.query<{ id: string }>(`insert into expense_categories (name, type, sort) values ($1, $2, 500) returning id`, [e.category, e.vehicle_code ? 'vehicle' : 'general'])
    const v = await vid(e.vehicle_code)
    const [row] = await q.query<{ id: string; code: string }>(
      `insert into expenses (code, expense_date, vehicle_id, category_id, description, currency, amount, rate, legacy_payment_status, receipt_ref, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id, code`,
      [e.code, e.expense_date, v, cat.id, e.description, e.currency, e.amount, e.rate, e.legacy_payment_status, e.receipt_ref, e.notes],
    )
    expenseId.set(row.code, row.id)
    bump('Expenses', true)
  }

  // Investments (no code in the workbook: skip exact duplicates)
  for (const i of p.investments) {
    const [ex] = await q.query(
      `select 1 from investments where txn_date is not distinct from $1 and amount_pkr = $2 and coalesce(transfer_ref,'') = coalesce($3,'') and archived_at is null`,
      [i.txn_date, i.amount_pkr, i.transfer_ref],
    )
    if (ex) {
      bump('Investments', false)
      continue
    }
    await q.query(
      `insert into investments (txn_date, transfer_ref, amount_pkr, bank_charges_pkr, rate_jpy_per_pkr, conversion_charges_jpy, exchange_company, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [i.txn_date, i.transfer_ref, i.amount_pkr, i.bank_charges_pkr, i.rate_jpy_per_pkr, i.conversion_charges_jpy, i.exchange_company, i.notes],
    )
    bump('Investments', true)
  }

  // Sales
  const saleId = new Map<string, string>()
  for (const s of p.sales) {
    if (s.code) {
      const [ex] = await q.query<{ id: string }>(`select id from sales where code = $1`, [s.code])
      if (ex) {
        saleId.set(s.code, ex.id)
        bump('Sales', false)
        continue
      }
    }
    const v = await vid(s.vehicle_code)
    if (!v) {
      bump('Sales', false)
      continue
    }
    let buyer: string | null = null
    if (s.buyer_name) {
      const [b] = await q.query<{ id: string }>(`select id from buyers where lower(full_name) = lower($1) and coalesce(phone,'') = coalesce($2,'') and archived_at is null`, [s.buyer_name, s.buyer_phone])
      buyer = b?.id ?? (await q.query<{ id: string }>(`insert into buyers (full_name, phone) values ($1, $2) returning id`, [s.buyer_name, s.buyer_phone]))[0].id
    }
    const active = s.status !== 'cancelled' ? await q.query(`select 1 from sales where vehicle_id = $1 and status in ('reserved','completed') and archived_at is null`, [v]) : []
    if (active.length) {
      bump('Sales', false)
      continue
    }
    const [vehicle] = await q.query<{ status: string }>(`select status from vehicles where id = $1`, [v])
    const [row] = await q.query<{ id: string; code: string }>(
      `insert into sales (code, vehicle_id, buyer_id, sale_date, currency, price, rate, status, notes, previous_vehicle_status)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id, code`,
      [s.code, v, buyer, s.sale_date, s.currency, s.price, s.rate, s.status, s.notes, ['Sold', 'Reserved'].includes(vehicle.status) ? 'Ready for Sale' : vehicle.status],
    )
    if (s.status === 'completed') await q.query(`update vehicles set status = 'Sold' where id = $1`, [v])
    if (s.status === 'reserved') await q.query(`update vehicles set status = 'Reserved' where id = $1`, [v])
    saleId.set(row.code, row.id)
    bump('Sales', true)
  }

  // Payments
  for (const pm of p.payments) {
    if (pm.code) {
      const [ex] = await q.query(`select 1 from payments where code = $1`, [pm.code])
      if (ex) {
        bump('Payments', false)
        continue
      }
    }
    const v = await vid(pm.vehicle_code)
    const c = pm.container_code ? (containerId.get(pm.container_code) ?? (await q.query<{ id: string }>(`select id from containers where code = $1`, [pm.container_code]))[0]?.id ?? null) : null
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
    await q.query(
      `insert into payments (code, payment_date, direction, payment_type, vehicle_id, container_id, related_type, related_id, counterparty, currency, amount, rate, method, reference, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [pm.code, pm.payment_date, pm.direction, pm.payment_type, v, c, relatedType, relatedId, pm.counterparty, pm.currency, pm.amount, pm.rate, pm.method, pm.reference, pm.notes],
    )
    bump('Payments', true)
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
