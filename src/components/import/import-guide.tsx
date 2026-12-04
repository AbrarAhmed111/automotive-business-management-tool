import { FileSpreadsheet, Info } from 'lucide-react'

/*
 * What the Excel import reads (see src/lib/import.ts). Keep in step with the parser:
 * column letters, sheet names and accepted values here must match it.
 */

type Col = { col: string; name: string; type: string; note?: string; required?: boolean }
type Sheet = { name: string; what: string; skipWhen: string; cols: Col[] }

const CURRENCY = 'TZS, JPY, USD or PKR'
const RATE = 'Number: TZS per 1 unit. Not needed for TZS.'

const SHEETS: Sheet[] = [
  {
    name: 'Vehicles',
    what: 'One row per car. This sheet must exist.',
    skipWhen: 'Vehicle ID is empty',
    cols: [
      { col: 'A', name: 'Vehicle ID', type: 'Text, unique', note: 'e.g. VEH-0001', required: true },
      { col: 'B', name: 'Source', type: 'Text', note: 'Default: Japan Import' },
      { col: 'C', name: 'Make', type: 'Text', note: 'Empty = "Unknown"' },
      { col: 'D', name: 'Model', type: 'Text', note: 'Empty = "Unknown"' },
      { col: 'E', name: 'Year', type: 'Whole number' },
      { col: 'F', name: 'Engine', type: 'Text' },
      { col: 'G', name: 'Color', type: 'Text' },
      { col: 'H', name: 'Chassis Number', type: 'Text' },
      { col: 'I', name: 'Registration Number', type: 'Text' },
      { col: 'J', name: 'Purchase Date', type: 'Date' },
      { col: 'K', name: 'Current Status', type: 'Text', note: 'e.g. Purchased, In Transit, Arrived, Ready for Sale. Default: Purchased' },
      { col: 'L', name: 'Container ID', type: 'Text', note: 'Must match a Container ID' },
      { col: 'M', name: 'Freight Share %', type: 'Number', note: '0–100, or 0–1 (read as a percent)' },
      { col: 'N', name: 'Notes', type: 'Text' },
    ],
  },
  {
    name: 'Containers & Shipments',
    what: 'One row per container.',
    skipWhen: 'Container ID is empty',
    cols: [
      { col: 'A', name: 'Container ID', type: 'Text, unique', note: 'e.g. CONT-0001', required: true },
      { col: 'B', name: 'Shipment Date', type: 'Date' },
      { col: 'C', name: 'Shipping Company / Agent', type: 'Text' },
      { col: 'D', name: 'Container Ref. No.', type: 'Text' },
      { col: 'E', name: 'Bill of Lading (BL) No.', type: 'Text' },
      { col: 'F', name: 'Freight Amount', type: 'Number' },
      { col: 'G', name: 'Freight Currency', type: CURRENCY, note: 'Default: TZS' },
      { col: 'H', name: 'Exchange Rate', type: RATE },
      { col: 'W', name: 'Notes', type: 'Text' },
    ],
  },
  {
    name: 'Purchases',
    what: 'Buying price of each car.',
    skipWhen: 'Vehicle ID or buying price is empty',
    cols: [
      { col: 'A', name: 'Purchase ID', type: 'Text', note: 'Empty = generated' },
      { col: 'B', name: 'Vehicle ID', type: 'Text', note: 'Must match a Vehicle ID', required: true },
      { col: 'C', name: 'Purchase Source', type: 'Text' },
      { col: 'D', name: 'Purchase Date', type: 'Date' },
      { col: 'E', name: 'Auction / Seller', type: 'Text' },
      { col: 'F', name: 'Buying Currency', type: CURRENCY, note: 'Default: JPY' },
      { col: 'G', name: 'Buying Price', type: 'Number', required: true },
      { col: 'H', name: 'Exchange Rate', type: RATE },
      { col: 'J', name: 'Payment Status (info)', type: 'Text' },
      { col: 'K', name: 'Document Link', type: 'Text' },
      { col: 'L', name: 'Notes', type: 'Text' },
    ],
  },
  {
    name: 'Individual Expenses',
    what: 'Costs for a car, or general business costs (leave Vehicle ID empty).',
    skipWhen: 'Amount or category is empty',
    cols: [
      { col: 'A', name: 'Expense ID', type: 'Text', note: 'Empty = generated' },
      { col: 'B', name: 'Date', type: 'Date' },
      { col: 'C', name: 'Vehicle ID', type: 'Text', note: 'Empty = general business expense' },
      { col: 'E', name: 'Expense Category', type: 'Text', note: 'New names are added to the list', required: true },
      { col: 'F', name: 'Description', type: 'Text' },
      { col: 'G', name: 'Currency', type: CURRENCY, note: 'Default: TZS' },
      { col: 'H', name: 'Amount', type: 'Number', required: true },
      { col: 'I', name: 'Exchange Rate', type: RATE },
      { col: 'K', name: 'Payment Status (info)', type: 'Text' },
      { col: 'L', name: 'Receipt Reference / Link', type: 'Text' },
      { col: 'M', name: 'Notes', type: 'Text' },
    ],
  },
  {
    name: 'Investment & Currency Exchange',
    what: 'Money sent from Pakistan and converted to yen.',
    skipWhen: 'Amount Sent is empty',
    cols: [
      { col: 'A', name: 'Transaction Date', type: 'Date' },
      { col: 'B', name: 'Investment / Transfer Ref.', type: 'Text' },
      { col: 'C', name: 'Amount Sent (PKR)', type: 'Number', required: true },
      { col: 'D', name: 'Bank Transfer Charges (PKR)', type: 'Number', note: 'Default: 0' },
      { col: 'F', name: 'Exchange Rate', type: 'Number: JPY per 1 PKR' },
      { col: 'H', name: 'Conversion Charges (JPY)', type: 'Number', note: 'Default: 0' },
      { col: 'K', name: 'Exchange Company / Bank', type: 'Text' },
      { col: 'L', name: 'Notes', type: 'Text' },
    ],
  },
  {
    name: 'Sales',
    what: 'One row per sale. The car status changes to Sold or Reserved.',
    skipWhen: 'Vehicle ID or price is empty',
    cols: [
      { col: 'A', name: 'Sale ID', type: 'Text', note: 'Empty = generated' },
      { col: 'B', name: 'Vehicle ID', type: 'Text', note: 'Must match a Vehicle ID', required: true },
      { col: 'C', name: 'Sale Date', type: 'Date' },
      { col: 'D', name: 'Customer Name', type: 'Text', note: 'Creates the buyer if new' },
      { col: 'E', name: 'Customer Phone', type: 'Text' },
      { col: 'F', name: 'Sale Currency', type: CURRENCY, note: 'Default: TZS' },
      { col: 'G', name: 'Selling Price', type: 'Number', required: true },
      { col: 'H', name: 'Exchange Rate', type: RATE },
      { col: 'J', name: 'Sale Status', type: 'Completed, Reserved or Cancelled', note: 'Default: Completed' },
      { col: 'K', name: 'Notes', type: 'Text' },
    ],
  },
  {
    name: 'Payments',
    what: 'Money in and money out.',
    skipWhen: 'Amount or date is empty',
    cols: [
      { col: 'A', name: 'Payment Reference', type: 'Text', note: 'Empty = generated' },
      { col: 'B', name: 'Payment Date', type: 'Date', required: true },
      { col: 'C', name: 'Money In / Money Out', type: '"Money In" or "Money Out"', note: 'Default: Money Out' },
      { col: 'D', name: 'Payment Type', type: 'Vehicle Purchase, Container Freight, Vehicle Expense, General Business Expense, Customer Sale or Other', note: 'Default: Other' },
      { col: 'E', name: 'Vehicle ID', type: 'Text' },
      { col: 'F', name: 'Container ID', type: 'Text' },
      { col: 'G', name: 'Related Record ID', type: 'Text', note: 'Purchase, Expense or Sale ID' },
      { col: 'H', name: 'Recipient / Sender', type: 'Text' },
      { col: 'I', name: 'Currency', type: CURRENCY, note: 'Default: TZS' },
      { col: 'J', name: 'Amount', type: 'Number', required: true },
      { col: 'K', name: 'Exchange Rate', type: RATE },
      { col: 'M', name: 'Payment Method', type: 'Text' },
      { col: 'N', name: 'Receipt / Document Link', type: 'Text' },
      { col: 'O', name: 'Notes', type: 'Text' },
    ],
  },
]

export function ImportGuide() {
  return (
    <section className="mb-5 rounded-xl border bg-card p-5 shadow-xs">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
          <Info className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">Before you upload: what the file must look like</h2>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-muted-foreground">
            <li>
              File type: <span className="font-medium text-foreground">.xlsx</span> (Excel). Old .xls and .csv files are not supported — open them in Excel
              and save as .xlsx.
            </li>
            <li>
              Use the tracker workbook layout: <span className="font-medium text-foreground">headers in row 4, data from row 5</span>. Columns are read by
              letter, so do not insert, delete or move columns.
            </li>
            <li>
              Sheet names must match those below (upper/lower case does not matter). Only <span className="font-medium text-foreground">Vehicles</span> is
              required; other sheets can be missing or empty.
            </li>
            <li>
              Dates: real Excel dates, <span className="num">2026-03-15</span>, or day first: <span className="num">15/03/2026</span>,{' '}
              <span className="num">15-03-26</span>.
            </li>
            <li>
              Numbers: plain numbers. Commas and a currency prefix (TZS, JPY, USD, PKR, ¥, $) are removed. Missing exchange rates are flagged, never
              guessed.
            </li>
            <li>Total, TZS and “Row Check” columns are ignored — the app calculates every total itself.</li>
            <li>
              Optional <span className="font-medium text-foreground">Lists</span> sheet (from row 2): column C adds vehicle statuses, column D adds expense
              categories, column E sets the category type (Vehicle or General).
            </li>
          </ul>

          <details className="group mt-4">
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium text-brand hover:underline">
              <FileSpreadsheet className="size-4" /> Show all sheets and columns
            </summary>
            <div className="mt-3 space-y-3">
              {SHEETS.map(s => (
                <div key={s.name} className="overflow-hidden rounded-lg border">
                  <div className="flex flex-wrap items-baseline gap-x-2 border-b bg-muted/50 px-3 py-2">
                    <span className="text-sm font-semibold">{s.name}</span>
                    <span className="text-xs text-muted-foreground">{s.what}</span>
                    <span className="ml-auto text-xs text-muted-foreground">Row skipped when: {s.skipWhen}</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="text-left text-muted-foreground">
                        <tr>
                          <th className="w-10 px-3 py-1.5 font-medium">Col</th>
                          <th className="px-3 py-1.5 font-medium">Field</th>
                          <th className="px-3 py-1.5 font-medium">Type / allowed values</th>
                          <th className="px-3 py-1.5 font-medium">Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {s.cols.map(c => (
                          <tr key={c.col} className="border-t">
                            <td className="num px-3 py-1.5 font-medium">{c.col}</td>
                            <td className="px-3 py-1.5">
                              {c.name}
                              {c.required && <span className="ml-1 text-negative">*</span>}
                            </td>
                            <td className="px-3 py-1.5">{c.type}</td>
                            <td className="px-3 py-1.5 text-muted-foreground">{c.note}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
              <p className="text-xs text-muted-foreground">
                <span className="text-negative">*</span> Required. Columns not listed are not read.
              </p>
            </div>
          </details>
        </div>
      </div>
    </section>
  )
}
