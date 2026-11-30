import 'server-only'
import ExcelJS from 'exceljs'
import { query, type Row } from '@/lib/db'
import type { ReportCol } from '@/lib/reports'
import { getDashboard, getSettings } from '@/lib/data'

const MONEY_FMT = '#,##0;[Red]-#,##0'
const MONEY2_FMT = '#,##0.00;[Red]-#,##0.00'

const cur = (c: ReportCol, row: Row) => (c.currencyKey ? (row[c.currencyKey] ?? c.currencyKey) : 'TZS')

function cellValue(c: ReportCol, row: Row) {
  const v = row[c.key]
  if (v === null || v === undefined || v === '') return null
  if (c.type === 'money' || c.type === 'number' || c.type === 'rate' || c.type === 'pct') {
    const n = Number(v)
    return Number.isFinite(n) ? n : String(v)
  }
  if (Array.isArray(v)) return v.join(', ')
  return String(v)
}

export function toCsv(cols: ReportCol[], rows: Row[]) {
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const lines = [cols.map(c => esc(c.label)).join(',')]
  for (const r of rows) lines.push(cols.map(c => esc(r[c.key] === null || r[c.key] === undefined ? '' : Array.isArray(r[c.key]) ? r[c.key].join(', ') : r[c.key])).join(','))
  return '﻿' + lines.join('\r\n')
}

function addSheet(wb: ExcelJS.Workbook, name: string, cols: ReportCol[], rows: Row[], title?: string) {
  const ws = wb.addWorksheet(name.slice(0, 31), { views: [{ state: 'frozen', ySplit: title ? 2 : 1 }] })
  if (title) {
    ws.addRow([title]).font = { bold: true, size: 13 }
  }
  const header = ws.addRow(cols.map(c => c.label))
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  header.eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF262A33' } }
    cell.alignment = { vertical: 'middle' }
  })
  for (const r of rows) ws.addRow(cols.map(c => cellValue(c, r)))
  const first = (title ? 2 : 1) + 1
  const last = first + rows.length - 1
  if (rows.length && cols.some(c => c.total)) {
    const totalRow = ws.addRow(
      cols.map((c, i) => {
        if (i === 0) return 'Total'
        if (!c.total) return null
        const col = ws.getColumn(i + 1).letter
        return { formula: `SUM(${col}${first}:${col}${last})` }
      }),
    )
    totalRow.font = { bold: true }
    totalRow.eachCell(cell => {
      cell.border = { top: { style: 'thin' } }
    })
  }
  cols.forEach((c, i) => {
    const col = ws.getColumn(i + 1)
    const maxLen = Math.max(c.label.length, ...rows.slice(0, 200).map(r => String(cellValue(c, r) ?? '').length))
    col.width = Math.min(Math.max(10, maxLen + 2), 48)
    if (c.type === 'money') col.numFmt = rows.some(r => cur(c, r) === 'USD') ? MONEY2_FMT : MONEY_FMT
    if (c.type === 'rate') col.numFmt = '0.########'
    if (c.type === 'pct') col.numFmt = '0.0"%"'
    if (c.type === 'number') col.numFmt = '#,##0'
  })
  if (rows.length) ws.autoFilter = { from: { row: first - 1, column: 1 }, to: { row: first - 1, column: cols.length } }
  return ws
}

export async function reportToXlsx(title: string, cols: ReportCol[], rows: Row[], subtitle: string) {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Auto Business Dashboard'
  wb.created = new Date()
  addSheet(wb, title, cols, rows, `${title} — ${subtitle}`)
  return Buffer.from(await wb.xlsx.writeBuffer())
}

/** Full backup in the same shape as the original Excel tracker. */
export async function fullWorkbook() {
  const [settings, dash, vehicles, containers, purchases, expenses, investments, sales, payments, suppliers, buyers] = await Promise.all([
    getSettings(),
    getDashboard(null, null),
    query(`select v.*, coalesce(v.registration_number,'') reg from v_vehicles v order by code`),
    query(`select c.*, array_to_string(c.vehicle_codes, ', ') vehicles from v_containers c order by code`),
    query(`select * from v_purchases order by code`),
    query(`select * from v_expenses order by code`),
    query(`select i.*, s.name supplier_name from investments i left join suppliers s on s.id = i.supplier_id where i.archived_at is null order by txn_date, code`),
    query(`select * from v_sales order by code`),
    query(`select p.*, v.code vehicle_code, c.code container_code, coalesce(pur.code, ex.code, ct.code, sl.code) related_code
             from payments p left join vehicles v on v.id = p.vehicle_id left join containers c on c.id = p.container_id
             left join vehicle_purchases pur on p.related_type='purchase' and pur.id = p.related_id
             left join expenses ex on p.related_type='expense' and ex.id = p.related_id
             left join containers ct on p.related_type='container' and ct.id = p.related_id
             left join sales sl on p.related_type='sale' and sl.id = p.related_id
            where p.archived_at is null order by payment_date, code`),
    query(`select * from v_supplier_balances order by name`),
    query(`select * from buyers where archived_at is null order by full_name`),
  ])
  const wb = new ExcelJS.Workbook()
  wb.creator = settings.business_name
  wb.created = new Date()

  const k = dash.kpis
  const summary: Row[] = [
    ['Total vehicles purchased', k.vehicles.total, 'number'],
    ['Vehicles in stock', k.vehicles.inStock, 'number'],
    ['Vehicles sold', k.vehicles.sold, 'number'],
    ['Vehicles in transit', k.vehicles.inTransit, 'number'],
    ['Total investment sent (PKR)', k.investment.pkrSent, 'money'],
    ['Total PKR converted (net)', k.investment.pkrConverted, 'money'],
    ['Total JPY received', k.investment.jpyReceived, 'money'],
    ['Total JPY spent', k.investment.jpySpent, 'money'],
    ['Remaining JPY balance', k.investment.jpyRemaining, 'money'],
    ['Total purchase costs (TZS)', k.costs.purchases, 'money'],
    ['Total freight (TZS)', k.costs.freight, 'money'],
    ['Total individual vehicle expenses (TZS)', k.costs.vehicleExpenses, 'money'],
    ['Total landed cost (TZS)', k.costs.landedAllVehicles, 'money'],
    ['Total sales (TZS)', k.sales.total, 'money'],
    ['Landed cost of sold vehicles (TZS)', k.sales.landedSold, 'money'],
    ['Profit / loss on sold vehicles (TZS)', k.sales.profit, 'money'],
    ['Stock value at landed cost (TZS)', k.sales.stockValue, 'money'],
    ['General business expenses (TZS)', k.sales.generalExpenses, 'money'],
    ['Profit after general expenses (TZS)', k.sales.profitAfterGeneral, 'money'],
    ['Cash received (TZS)', k.cash.in, 'money'],
    ['Cash paid (TZS)', k.cash.out, 'money'],
    ['Outstanding customer payments (TZS)', k.cash.customerOutstanding, 'money'],
    ['Outstanding supplier payments (TZS)', k.cash.supplierOutstanding, 'money'],
    ['Costs not linked to a vehicle (should be 0)', k.checks.unlinkedCosts, 'money'],
    ['Data rows needing attention (should be 0)', k.checks.needsAttention, 'number'],
  ].map(([label, value]) => ({ label, value }))
  addSheet(wb, 'Dashboard', [{ key: 'label', label: 'Metric' }, { key: 'value', label: 'Value', type: 'money' }], summary, `${settings.business_name} — exported ${new Date().toISOString().slice(0, 10)}`)

  addSheet(wb, 'Vehicles', [
    { key: 'code', label: 'Vehicle ID' }, { key: 'source', label: 'Source' }, { key: 'make', label: 'Make' }, { key: 'model', label: 'Model' },
    { key: 'year', label: 'Year', type: 'number' }, { key: 'engine', label: 'Engine' }, { key: 'color', label: 'Color' },
    { key: 'chassis_number', label: 'Chassis Number' }, { key: 'registration_number', label: 'Registration Number' },
    { key: 'purchase_date', label: 'Purchase Date' }, { key: 'status', label: 'Current Status' }, { key: 'container_code', label: 'Container ID' },
    { key: 'freight_share_pct', label: 'Freight Share %', type: 'number' }, { key: 'notes', label: 'Notes' },
    { key: 'purchase_tzs', label: 'Purchase Cost (TZS)', type: 'money', total: true }, { key: 'expenses_tzs', label: 'Individual Expenses (TZS)', type: 'money', total: true },
    { key: 'freight_tzs', label: 'Allocated Container Freight (TZS)', type: 'money', total: true }, { key: 'landed_cost_tzs', label: 'Total Landed Cost (TZS)', type: 'money', total: true },
    { key: 'sale_value_tzs', label: 'Sale Value (TZS)', type: 'money', total: true }, { key: 'profit_tzs', label: 'Profit / Loss (TZS)', type: 'money', total: true },
  ], vehicles)

  addSheet(wb, 'Containers & Shipments', [
    { key: 'code', label: 'Container ID' }, { key: 'shipment_date', label: 'Shipment Date' }, { key: 'shipping_company', label: 'Shipping Company / Agent' },
    { key: 'container_ref', label: 'Container Ref. No.' }, { key: 'bl_number', label: 'Bill of Lading (BL) No.' },
    { key: 'freight_amount', label: 'Freight Amount', type: 'money' }, { key: 'freight_currency', label: 'Freight Currency' },
    { key: 'rate', label: 'Exchange Rate (TZS per 1 unit)', type: 'rate' }, { key: 'freight_tzs', label: 'Total Freight (TZS)', type: 'money', total: true },
    { key: 'vehicle_count', label: 'Vehicles Linked', type: 'number' }, { key: 'vehicles', label: 'Vehicles' },
    { key: 'allocated_tzs', label: 'Freight Allocated to Vehicles (TZS)', type: 'money', total: true }, { key: 'unallocated_tzs', label: 'Unallocated Freight (TZS)', type: 'money', total: true },
    { key: 'paid_tzs', label: 'Freight Paid (TZS)', type: 'money', total: true }, { key: 'balance_tzs', label: 'Freight Balance Due (TZS)', type: 'money', total: true }, { key: 'notes', label: 'Notes' },
  ], containers)

  addSheet(wb, 'Purchases', [
    { key: 'code', label: 'Purchase ID' }, { key: 'vehicle_code', label: 'Vehicle ID' }, { key: 'purchase_source', label: 'Purchase Source' },
    { key: 'purchase_date', label: 'Purchase Date' }, { key: 'seller', label: 'Auction / Seller' }, { key: 'currency', label: 'Buying Currency' },
    { key: 'amount', label: 'Buying Price (original currency)', type: 'money' }, { key: 'rate', label: 'Exchange Rate (TZS per 1 unit)', type: 'rate' },
    { key: 'amount_tzs', label: 'Buying Price (TZS)', type: 'money', total: true }, { key: 'payment_status', label: 'Payment Status' },
    { key: 'paid_tzs', label: 'Paid (TZS)', type: 'money', total: true }, { key: 'balance_tzs', label: 'Balance (TZS)', type: 'money', total: true },
    { key: 'document_ref', label: 'Document Link' }, { key: 'notes', label: 'Notes' }, { key: 'vehicle_name', label: 'Make & Model' },
    { key: 'vehicle_year', label: 'Year' }, { key: 'chassis_number', label: 'Chassis Number' },
  ], purchases.map(p => ({ ...p, seller: [p.supplier_name, p.seller_text].filter(Boolean).join(' · ') })))

  addSheet(wb, 'Individual Expenses', [
    { key: 'code', label: 'Expense ID' }, { key: 'expense_date', label: 'Date' }, { key: 'vehicle_code', label: 'Vehicle ID' },
    { key: 'scope_label', label: 'Scope' }, { key: 'category_name', label: 'Expense Category' }, { key: 'description', label: 'Description' },
    { key: 'currency', label: 'Currency' }, { key: 'amount', label: 'Amount (original currency)', type: 'money' },
    { key: 'rate', label: 'Exchange Rate (TZS per 1 unit)', type: 'rate' }, { key: 'amount_tzs', label: 'Amount (TZS)', type: 'money', total: true },
    { key: 'payment_status', label: 'Payment Status' }, { key: 'paid_to', label: 'Paid to' }, { key: 'receipt_ref', label: 'Receipt Reference / Link' }, { key: 'notes', label: 'Notes' },
  ], expenses.map(e => ({ ...e, scope_label: e.scope === 'vehicle' ? 'Vehicle-specific' : 'General Business', paid_to: e.supplier_name ?? e.payee })))

  addSheet(wb, 'Investment & Currency Exchange', [
    { key: 'txn_date', label: 'Transaction Date' }, { key: 'transfer_ref', label: 'Investment / Transfer Ref.' },
    { key: 'amount_pkr', label: 'Amount Sent (PKR)', type: 'money', total: true }, { key: 'bank_charges_pkr', label: 'Bank Transfer Charges (PKR)', type: 'money', total: true },
    { key: 'net_pkr', label: 'Net PKR Converted', type: 'money', total: true }, { key: 'rate_jpy_per_pkr', label: 'Actual Exchange Rate (JPY per 1 PKR)', type: 'rate' },
    { key: 'jpy_received', label: 'JPY Received', type: 'money', total: true }, { key: 'conversion_charges_jpy', label: 'Currency Conversion Charges (JPY)', type: 'money', total: true },
    { key: 'net_jpy', label: 'Net JPY Available', type: 'money', total: true }, { key: 'fees_pkr_equiv', label: 'Total Fees (PKR equivalent)', type: 'money', total: true },
    { key: 'company', label: 'Exchange Company / Bank' }, { key: 'notes', label: 'Notes' },
  ], investments.map(i => ({ ...i, company: i.supplier_name ?? i.exchange_company })))

  addSheet(wb, 'Sales', [
    { key: 'code', label: 'Sale ID' }, { key: 'vehicle_code', label: 'Vehicle ID' }, { key: 'sale_date', label: 'Sale Date' },
    { key: 'buyer_name', label: 'Customer Name' }, { key: 'buyer_phone', label: 'Customer Phone' }, { key: 'currency', label: 'Sale Currency' },
    { key: 'price', label: 'Selling Price (original currency)', type: 'money' }, { key: 'rate', label: 'Exchange Rate (TZS per 1 unit)', type: 'rate' },
    { key: 'price_tzs', label: 'Selling Price (TZS)', type: 'money', total: true }, { key: 'discount_tzs', label: 'Discount (TZS)', type: 'money', total: true },
    { key: 'status', label: 'Sale Status' }, { key: 'counted_value_tzs', label: 'Counted Sale Value (TZS)', type: 'money', total: true },
    { key: 'received_tzs', label: 'Received from Customer (TZS)', type: 'money', total: true }, { key: 'balance_tzs', label: 'Balance Due (TZS)', type: 'money', total: true }, { key: 'notes', label: 'Notes' },
  ], sales)

  addSheet(wb, 'Payments', [
    { key: 'code', label: 'Payment Reference' }, { key: 'payment_date', label: 'Payment Date' }, { key: 'direction_label', label: 'Money In / Money Out' },
    { key: 'type_label', label: 'Payment Type' }, { key: 'vehicle_code', label: 'Vehicle ID' }, { key: 'container_code', label: 'Container ID' },
    { key: 'related_code', label: 'Related Record ID' }, { key: 'counterparty', label: 'Recipient / Sender' }, { key: 'currency', label: 'Currency' },
    { key: 'amount', label: 'Amount (original currency)', type: 'money' }, { key: 'rate', label: 'Exchange Rate (TZS per 1 unit)', type: 'rate' },
    { key: 'amount_tzs', label: 'Amount (TZS)', type: 'money' }, { key: 'method', label: 'Payment Method' }, { key: 'reference', label: 'Receipt / Document Link' }, { key: 'notes', label: 'Notes' },
  ], payments.map(p => ({
    ...p,
    direction_label: p.direction === 'in' ? 'Money In' : 'Money Out',
    type_label: String(p.payment_type).replace(/_/g, ' ').replace(/\b\w/g, (m: string) => m.toUpperCase()),
  })))

  addSheet(wb, 'Suppliers', [
    { key: 'code', label: 'Code' }, { key: 'name', label: 'Supplier' }, { key: 'supplier_type', label: 'Type' },
    { key: 'billed_tzs', label: 'Billed (TZS)', type: 'money', total: true }, { key: 'paid_tzs', label: 'Paid (TZS)', type: 'money', total: true },
    { key: 'balance_tzs', label: 'Outstanding (TZS)', type: 'money', total: true },
  ], suppliers)
  addSheet(wb, 'Buyers', [
    { key: 'code', label: 'Code' }, { key: 'full_name', label: 'Name' }, { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email' },
    { key: 'location', label: 'Location' }, { key: 'notes', label: 'Notes' },
  ], buyers)

  return Buffer.from(await wb.xlsx.writeBuffer())
}
