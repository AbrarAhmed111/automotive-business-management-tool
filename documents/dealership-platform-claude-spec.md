# Automotive Import Business Management Dashboard

## Product Requirements, Technical Architecture & Claude Code Implementation Guide

> **Purpose:** Build a private, owner-only business management dashboard
> for a Tanzania-based business that imports vehicles from Japan (and
> buys/sells vehicles locally in Tanzania). The dashboard replaces the
> owner's Excel workbook
> (`documents/Automotive_Business_Management_Tracker_Upgraded.xlsx`) as
> the single place where vehicles, containers, purchases, expenses,
> investment capital, currency exchange, sales, payments, profit and
> balances are recorded and reported.
>
> **Scope change:** There is **no public website** and **no
> customer-facing features** (no public inventory, enquiry forms,
> import-request forms, sell-your-car submissions, lead pipeline, SEO,
> WhatsApp buttons or customer emails). The only user is the business
> owner.
>
> **Instruction to Claude:** Treat this document as the primary product
> specification. First inspect the existing repository and identify its
> current state. If the repository is empty, scaffold the application
> using the stack below. Do not build a static UI or mock dashboard:
> implement real database-backed workflows, authentication, storage,
> validation and business calculations. Every feature of the Excel
> workbook described in section 3 must exist in the app. Work in small,
> verifiable phases and keep the application runnable.

------------------------------------------------------------------------

# 1. Product vision

One secure, login-protected web application used by the business owner
to:

- Register every vehicle, whether imported from Japan or bought locally
  in Tanzania.
- Record each shipping container once and split its freight across the
  vehicles in it automatically.
- Record vehicle purchases in their original currency with the actual
  exchange rate used.
- Record every vehicle-specific expense and every general business
  overhead, kept separate.
- Track investment capital sent from Pakistan (PKR), its conversion to
  JPY, bank and conversion fees, and the remaining JPY balance.
- Record sales (reserved, completed, cancelled) and customer payments
  (instalments), with outstanding balances.
- Record every actual money movement (money in / money out) and see
  outstanding supplier and customer balances.
- See landed cost and profit/loss per vehicle and for the whole
  business on a live dashboard.
- Get automatic data-quality warnings (the Excel "Row Check" columns).
- Upload and keep private documents (auction sheets, BL, invoices,
  receipts, customs papers) and vehicle photos.
- Filter, print and export reports (CSV and Excel), and back up data.

## Product principles

1. **Financial accuracy first:** never silently overwrite original
   transaction amounts or exchange rates. Historical rows are never
   recalculated with a newer rate.
2. **No double counting:** buying price lives only in Purchases,
   container freight lives only in Containers, other costs live only in
   Expenses. Payments only settle those records; they are never added
   to cost.
3. **Investment is not expense:** PKR capital sent and converted to JPY
   is tracked as capital movement, never as vehicle cost.
4. **One source of truth:** each vehicle, container, purchase and sale
   is entered once and referenced everywhere else.
5. **Traceability:** financial and status changes are timestamped and
   recorded in an audit log.
6. **Private by default:** all data is private to the owner. Nothing is
   publicly readable.
7. **Real functionality:** every visible action must work, validate,
   persist and show clear success/error feedback.
8. **Faster than Excel:** data entry must be quicker and safer than the
   spreadsheet (dropdowns, auto-fill, inline validation, keyboard-first
   forms).

------------------------------------------------------------------------

# 2. Business context

- Imports used vehicles from Japan (auctions, exporters) into Tanzania,
  usually shipped in containers holding several vehicles (sometimes
  shipped directly, not in a container).
- Also buys vehicles locally in Tanzania ("Local Tanzania" source).
- Sells vehicles in Tanzania, sometimes on instalments; vehicles can be
  reserved before sale.
- Investment capital comes from Pakistan in PKR and is converted to JPY
  to pay Japanese suppliers.

### Currencies

- **TZS** — reporting currency and normal selling currency.
- **JPY** — vehicle purchases, Japan-side expenses, freight.
- **USD** — some freight and service charges.
- **PKR** — investment capital sent from Pakistan.

### Exchange-rate conventions (from the workbook)

- Purchases, expenses, freight, sales and payments: rate stored as
  **TZS per 1 unit** of the transaction currency (e.g. 1 JPY = 17.5 TZS
  → `17.5`). TZS rows need no rate (rate = 1).
- Investment conversions: rate stored as **JPY per 1 PKR** (the actual
  rate received from the exchange company/bank).
- Every row stores its own rate. A rate entered or suggested in
  settings is only a default for new entries; it never changes old
  rows. Never imply a manually entered rate is a live market rate.

### Defaults

- Store timestamps in UTC; display in the configured timezone
  (default `Africa/Dar_es_Salaam`).
- Do not hardcode tax rates, customs rules, exchange rates or legal
  advice. The app is an operational tracker, not a statutory accounting
  or tax system.

------------------------------------------------------------------------

# 3. Features carried over from the Excel workbook

The workbook has these sheets: Dashboard, Start Here, Vehicles,
Containers & Shipments, Purchases, Individual Expenses, Investment &
Currency Exchange, Sales, Payments, Lists. Each maps to an app module.
All formulas below must be reproduced as server-side calculations (SQL
views/functions), not client-side only.

## 3.1 Vehicles (Vehicle Register)

Workbook columns: Vehicle ID, Source (Japan Import / Local Tanzania),
Make, Model, Year, Engine, Color, Chassis Number, Registration Number,
Purchase Date, Current Status, Container ID, Freight Share % (optional),
Notes.

Calculated per vehicle:

- **Purchase Cost (TZS)** = sum of this vehicle's purchases (TZS).
- **Individual Expenses (TZS)** = sum of this vehicle's expenses (TZS).
- **Allocated Container Freight (TZS)** — see 3.2.
- **Total Landed Cost (TZS)** = purchase cost + individual expenses +
  allocated freight.
- **Sale Value (TZS)** = counted sale value from Sales.
- **Profit / Loss (TZS)** = sale value − landed cost, shown only when
  the vehicle has a counted sale.

Checks: unique Vehicle ID (auto-generated `VEH-0001` style, never
reused); container must exist; Freight Share % requires a container.

## 3.2 Containers & Shipments

Workbook columns: Container ID, Shipment Date, Shipping Company / Agent,
Container Ref. No., Bill of Lading (BL) No., Freight Amount, Freight
Currency, Exchange Rate (TZS per 1 unit), Notes.

Calculated per container:

- **Total Freight (TZS)** = freight amount × rate (or amount if TZS).
- **Vehicles Linked** = count and list of vehicles with this container
  (no limit of 8 as in Excel).
- **Freight allocation rule:** a vehicle with a manual Freight Share %
  gets `total freight × share %`. Vehicles without a share split the
  remainder equally: `total freight × max(0, 1 − sum of manual shares)
  ÷ number of vehicles without a share`. With no manual shares, every
  vehicle gets `total ÷ vehicle count`.
- **Freight Allocated to Vehicles** and **Unallocated Freight (TZS)**
  (must reach 0; warn otherwise, e.g. shares over 100%).
- **Freight Paid (TZS)** = money-out payments linked to this container.
- **Freight Balance Due (TZS)** = total freight − freight paid.

Freight must never also be entered as a vehicle expense. Direct
(non-container) shipping is recorded as the vehicle expense category
"Direct Shipping (non-container)".

## 3.3 Purchases

Workbook columns: Purchase ID, Vehicle ID, Purchase Source (e.g.
JAPAN), Purchase Date, Auction / Seller, Buying Currency, Buying Price
(original currency), Exchange Rate (TZS per 1 unit), Payment Status
(info), Document Link, Notes. Auto-filled from the vehicle: Make &
Model, Year, Chassis Number.

- **Buying Price (TZS)** = price × rate.
- Actual money paid is recorded in Payments, not here.
- Checks: vehicle must exist; price, currency and (non-TZS) rate
  required.

## 3.4 Individual Expenses (vehicle and general)

Workbook columns: Expense ID, Date, Vehicle ID (blank = general
business expense), Scope (auto), Expense Category, Description,
Currency, Amount (original currency), Exchange Rate, Payment Status
(info), Receipt Reference / Link, Notes.

- **Amount (TZS)** = amount × rate.
- **Scope** is derived: has a Vehicle ID → "Vehicle-specific"; no
  Vehicle ID and the category type is General → "General Business";
  no Vehicle ID and a vehicle-type category → error "Needs Vehicle ID".
- General overheads are shown separately and never allocated to
  vehicles.

In the app, keep one expenses table with a `scope` column, or two tables
(`vehicle_expenses`, `business_expenses`) — but the derived-scope rule
and validation must hold either way.

**Seed vehicle categories (from the Lists sheet):** RIKSO, Inspection
Charges, Repair and Maintenance, Local Transport, Port Charges, Customs
/ Duties, Clearing Charges, Registration Charges, Auction Fees,
Insurance, VAT, Direct Shipping (non-container), Other Expenses.

**Seed general categories:** Office Rent, Internet, Salaries,
Marketing, Bank Charges, Fuel, Other General Expense.

Buying Price and Freight are deliberately not expense categories. The
owner can add, rename (with care) and deactivate categories; used
categories cannot be deleted.

## 3.5 Investment & Currency Exchange (PKR → JPY)

Workbook columns: Transaction Date, Investment / Transfer Ref., Amount
Sent (PKR), Bank Transfer Charges (PKR), Actual Exchange Rate (JPY per
1 PKR), Currency Conversion Charges (JPY), Exchange Company / Bank,
Notes.

Calculated per row:

- **Net PKR Converted** = amount sent − bank charges.
- **JPY Received** = net PKR × rate.
- **Net JPY Available** = JPY received − conversion charges.
- **Total Fees (PKR equiv.)** = bank charges + (conversion charges ÷
  rate).

Checks: date, amount and rate required; charges cannot exceed amount
sent.

**JPY wallet:** Remaining JPY Balance = total net JPY available − total
JPY money-out payments. Show a running JPY ledger so the owner sees
where every yen went.

## 3.6 Sales

Workbook columns: Sale ID, Vehicle ID, Sale Date, Customer Name,
Customer Phone, Sale Currency, Selling Price (original currency),
Exchange Rate, Sale Status (Reserved / Completed / Cancelled), Notes.

- **Selling Price (TZS)** = price × rate.
- **Counted Sale Value (TZS)** = selling price TZS, except 0 when
  status is Reserved or Cancelled.
- **Received from Customer (TZS)** = money-in "Customer Sale" payments
  for the vehicle − money-out "Customer Sale" payments (refunds).
- **Balance Due (TZS)** = counted sale value − received.
- Only one active (Reserved or Completed) sale per vehicle — enforce
  with a database constraint.
- Completing a sale sets the vehicle status to Sold in the same
  transaction; reserving sets Reserved; cancelling restores the
  previous status.

Customer details: keep a simple private `buyers` table (name, phone,
optional email, notes) so repeat buyers and their balances can be seen.
This is internal record-keeping only, not a customer portal.

## 3.7 Payments (actual money movement)

Workbook columns: Payment Reference, Payment Date, Money In / Money
Out, Payment Type, Vehicle ID, Container ID, Related Record ID,
Recipient / Sender, Currency, Amount (original currency), Exchange Rate,
Payment Method, Receipt / Document Link, Notes.

- **Amount (TZS)** = amount × rate.
- **Payment types:** Vehicle Purchase, Container Freight, Vehicle
  Expense, General Business Expense, Customer Sale, Other.
- **Payment methods:** Cash, Bank Transfer, Mobile Money, Card, Other.
- Payments settle recorded costs and sales; they never add to cost.
- PKR investments are recorded in Investment, not Payments.
- Checks: unique payment reference; date, direction, type, amount and
  rate required; linked vehicle/container must exist.

**Improvement over Excel:** a payment should link to the specific
purchase, expense, container or sale it settles (`related_type`,
`related_id`). The record's payment status (Unpaid / Partially Paid /
Paid) is then derived from linked payments instead of typed by hand.
Keep the record's original "payment status (info)" field only for
imported legacy rows.

## 3.8 Outstanding balances

- **Outstanding Customer Payments** = sum of positive sale balances.
- **Outstanding Supplier Payments** = purchases + vehicle expenses +
  container freight − money-out payments of type Vehicle Purchase,
  Vehicle Expense or Container Freight. Negative means paid in advance.
- Note in the UI: payments use the payment-date rate, so small currency
  differences may remain.
- Also show outstanding per supplier, per container and per vehicle.

## 3.9 Data quality checks ("Row Check" → Needs Attention)

Every Excel sheet has a Row Check column and the dashboard shows "Data
Rows Needing Attention (should be 0)". Reproduce this as a **Needs
Attention** panel listing each problem with a link to fix it. Most
checks should be prevented by form validation; the rest are surfaced:

- Duplicate IDs or payment references (blocked by unique constraints).
- Missing exchange rate on non-TZS rows; missing currency/amount.
- Vehicle or container ID not found.
- Freight Share % without a container; container shares above 100%;
  unallocated container freight.
- Vehicle-type expense with no vehicle.
- Investment charges exceeding amount sent.
- More than one active sale for a vehicle.
- **Costs Not Linked to a Vehicle (should be 0):** purchases + freight
  + vehicle expenses − total landed cost of all vehicles.
- Vehicles with no purchase record; containers with no vehicles.

## 3.10 Lists (dropdown values)

Manage in Settings: currencies, vehicle sources, vehicle statuses,
expense categories with type (Vehicle / General), payment methods,
payment types, money direction, payment status, sale status. Values in
use cannot be deleted, only deactivated.

Vehicle statuses (from the workbook): Purchased, In Transit, Arrived,
Customs Clearance, Ready for Sale, Reserved, Sold. Allow the owner to
add statuses (e.g. Inspection, Repairs) and an internal Archived state.

## 3.11 Dashboard (from the Dashboard sheet)

KPI groups, all calculated live from the database:

**Vehicles**
- Total Vehicles Purchased
- Vehicles In Stock (total − sold)
- Vehicles Sold (with a counted sale)
- Vehicles In Transit

**Investment & Currency (PKR → JPY)**
- Total Investment Sent (PKR)
- Total PKR Converted (net of bank charges)
- Total JPY Received
- Total JPY Spent
- Remaining JPY Balance (after fees)
- Bank Transfer Fees (PKR)
- Conversion Charges (JPY)
- Total Transfer & Conversion Fees (PKR equiv.)

**Costs (TZS)**
- Total Purchase Costs
- Total Freight Expenses (containers)
- Total Individual Vehicle Expenses
- Total Landed Cost (all vehicles)

**Sales & Profit (TZS)**
- Total Sales (counted)
- Landed Cost of Sold Vehicles
- Profit / Loss on Sold Vehicles
- Stock Value at Landed Cost (unsold)
- General Business Expenses (not in vehicle cost)
- Profit After General Expenses
- Costs Not Linked to a Vehicle (should be 0)
- Data Rows Needing Attention (should be 0)

**Payments & Balances (TZS)**
- Cash Received (money in)
- Cash Paid (money out)
- Outstanding Customer Payments
- Outstanding Supplier Payments (negative = paid in advance)

**Charts**
- Landed Cost Breakdown: buying price, allocated freight, and each
  vehicle expense category, plus "Other Vehicle Expenses".
- Sales vs Cost: landed cost of sold vehicles, total sales,
  profit/loss, unsold stock at cost.
- JPY Funding: JPY received, conversion charges, JPY spent, remaining
  balance.
- Vehicles by Status.

**Additions beyond Excel**
- Date-range filter (this month, last 30 days, this year, custom, all
  time) applied consistently to flow metrics. Stock metrics (in stock,
  stock value) are "as of" the end date.
- Sales, expenses and profit over time (monthly).
- General expenses by category and by month.
- Recent activity: latest vehicles, payments, sales, status changes.
- Reminders: outstanding customer balances, unpaid supplier/freight
  balances, reservations without sale, vehicles in stock for long
  periods (configurable days).
- Each KPI has a tooltip with its exact definition (section 9).

------------------------------------------------------------------------

# 4. Technology stack

Use current stable, mutually compatible versions. Avoid unnecessary
dependencies.

## Core

- **Next.js** (App Router) with TypeScript.
- **React**, **Tailwind CSS**, **shadcn/ui**.
- **Supabase** for PostgreSQL, Auth, Storage and Row Level Security.
- **Zod** for validation; **React Hook Form** for forms.
- **TanStack Table** for data tables.
- **Recharts** for charts.
- **Lucide React** icons, **date-fns**, **Sonner** toasts.
- A decimal library (e.g. `decimal.js`) for any money math done in
  TypeScript; authoritative totals come from PostgreSQL `numeric`.

## Supporting

- `@supabase/supabase-js`, `@supabase/ssr`.
- `exceljs` (or SheetJS) for importing the existing workbook and
  exporting reports to `.xlsx`.
- `react-dropzone` for uploads.
- `@react-pdf/renderer` or a print stylesheet for printable reports and
  sale receipts.
- `@tanstack/react-query` only where client caching clearly helps.

## Deployment

- Vercel for the Next.js app; hosted Supabase project.
- No email provider is required. (Optional later: password-reset email
  through Supabase Auth's default mailer or a configured SMTP.)

Do not add a separate backend. Use Server Components, Server Actions
and Route Handlers with a server-only data-access layer.

------------------------------------------------------------------------

# 5. Application architecture

``` text
src/
  app/
    (auth)/
      login/page.tsx
      forgot-password/page.tsx
      reset-password/page.tsx
    (app)/
      layout.tsx                 # protected shell: sidebar + topbar
      page.tsx                   # dashboard overview
      vehicles/page.tsx
      vehicles/new/page.tsx
      vehicles/[id]/page.tsx
      vehicles/[id]/edit/page.tsx
      containers/page.tsx
      containers/[id]/page.tsx
      purchases/page.tsx
      expenses/page.tsx          # vehicle + general, filter by scope
      investments/page.tsx       # PKR -> JPY and JPY wallet
      sales/page.tsx
      sales/[id]/page.tsx
      payments/page.tsx
      buyers/page.tsx
      buyers/[id]/page.tsx
      suppliers/page.tsx
      suppliers/[id]/page.tsx
      needs-attention/page.tsx
      reports/page.tsx
      import/page.tsx            # Excel import
      settings/page.tsx          # business profile, lists, rates, backup
      audit-log/page.tsx
    api/
      uploads/sign/route.ts
      export/[report]/route.ts
  components/
    ui/  layout/  forms/  data-table/  charts/  kpi/
  lib/
    supabase/ (client.ts, server.ts, admin.ts)
    auth/
    validations/
    calculations/
    formatters/
    actions/
    import/
  types/
supabase/
  migrations/
  seed.sql
```

The root URL `/` is the dashboard (redirects to `/login` when signed
out). There are no public pages.

## Architectural rules

- Server Components by default; Client Components only for
  interactivity.
- Service-role key strictly server-side; never in client bundles.
- Every route, Server Action and Route Handler verifies the session.
  Hiding a button is not authorization.
- Validate all inputs on the server, even if the client validates.
- Monetary columns are PostgreSQL `numeric`. Exchange rates are
  `numeric` with enough precision (e.g. `numeric(18,8)`). Never use
  JavaScript floats as the authoritative money source.
- Put calculated figures (TZS conversions, landed cost, freight
  allocation, balances, dashboard KPIs) in SQL views or functions so the
  dashboard, detail pages, reports and exports always agree.
- Use transactions/PostgreSQL functions for multi-step operations (sale
  completion + vehicle status, cancellations, imports).
- Index foreign keys and frequently filtered fields.
- Loading, empty, error and success states on every data page.

------------------------------------------------------------------------

# 6. Authentication and access

- **Single owner account.** Supabase Auth email/password login.
- No public sign-up. The owner account is created once (seed script or
  Supabase dashboard); sign-up is disabled in Supabase Auth settings.
- Password reset flow.
- Optional MFA (TOTP) for the owner — recommended.
- Session handled with `@supabase/ssr` secure cookies; expired sessions
  redirect to login; sign-out works.
- All pages are `noindex`; `robots.txt` disallows everything.
- `profiles` table linked to `auth.users` with `role` (default
  `owner`) and `is_active`. RLS on every table allows access only to
  active profiles. This keeps the door open for a future read-only
  accountant login without a schema change, but no team management UI
  is built now.
- Audit sensitive changes: financial edits, deletions/archives,
  rate changes, sale status changes, imports.
- Archive rather than hard-delete financial records.

------------------------------------------------------------------------

# 7. Database design

UUID primary keys plus human-readable codes generated by the database
(sequence per entity): `VEH-0001`, `CONT-0001`, `PUR-0001`, `EXP-0001`,
`INV-0001`, `SAL-0001`, `PAY-0001`, `SUP-0001`, `BUY-0001`. Imported
legacy codes (e.g. `CONT-1`) are kept as-is.

All tables: `created_at`, `updated_at`, `created_by`, `updated_by`,
`archived_at` (nullable) where relevant.

## 7.1 `profiles`

`id` (→ auth.users), `full_name`, `email`, `role`, `is_active`.

## 7.2 `business_settings`

Business name, logo, address, phone, email (for printed reports and
receipts), reporting currency (default TZS), timezone, default
indicative rates per currency (suggestions only), "long in stock"
threshold days, rounding precision.

## 7.3 Lookup tables

`currencies` (TZS, JPY, USD, PKR), `vehicle_sources`,
`vehicle_statuses` (with sort order and "counts as in stock" /
"counts as in transit" flags), `expense_categories` (name, `type`
vehicle/general, is_system, is_active), `payment_methods`,
`payment_types`.

## 7.4 `suppliers`

`supplier_code`, `name`, `supplier_type`
(auction/exporter/seller/shipping/inspection/clearing/transport/repair/exchange/other),
`country`, `contact_person`, `phone`, `email`, `address`, `notes`,
`is_active`. Used for auction/seller, shipping company, expense payee,
exchange company. Free-text fallback allowed for legacy rows.

## 7.5 `buyers`

`buyer_code`, `full_name`, `phone`, `email` (nullable), `location`,
`notes`.

## 7.6 `containers`

`container_code`, `shipment_date`, `shipping_supplier_id` (nullable),
`shipping_company_text`, `container_ref_no`, `bl_number`,
`freight_amount`, `freight_currency`, `exchange_rate_to_tzs`,
`freight_amount_tzs` (stored at save time), `notes`.

## 7.7 `vehicles`

`vehicle_code`, `source`, `make`, `model`, `variant`, `year`,
`engine` (text, e.g. "2400cc"), `engine_capacity_cc` (nullable),
`color`, `chassis_number`, `registration_number`, `mileage`
(optional), `transmission` (optional), `fuel_type` (optional),
`purchase_date`, `status`, `container_id` (nullable),
`freight_share_pct` (nullable, 0–100), `location`,
`expected_selling_price_tzs` (optional, for expected profit), `notes`.

Unique: `vehicle_code`; chassis number unique when present (warn, allow
owner override for legacy data).

### `vehicle_status_history`

`vehicle_id`, `old_status`, `new_status`, `changed_by`, `notes`,
`created_at`.

## 7.8 `vehicle_purchases`

`purchase_code`, `vehicle_id`, `purchase_source`, `purchase_date`,
`seller_supplier_id` (nullable), `auction_or_seller_text`,
`currency`, `amount`, `exchange_rate_to_tzs`, `amount_tzs`,
`legacy_payment_status`, `notes`.

Usually one purchase per vehicle; allow more (e.g. split invoices).

## 7.9 `expenses`

`expense_code`, `expense_date`, `vehicle_id` (nullable),
`scope` (vehicle/general, derived and checked by constraint:
vehicle-type category requires `vehicle_id`; general category requires
null `vehicle_id`), `category_id`, `description`, `currency`, `amount`,
`exchange_rate_to_tzs`, `amount_tzs`, `supplier_id` (nullable),
`payee_text`, `legacy_payment_status`, `receipt_reference`, `notes`.

## 7.10 `investments`

`investment_code`, `transaction_date`, `transfer_reference`,
`amount_sent_pkr`, `bank_charges_pkr`, `net_pkr` (computed),
`rate_jpy_per_pkr`, `jpy_received` (computed), `conversion_charges_jpy`,
`net_jpy` (computed), `total_fees_pkr_equiv` (computed),
`exchange_supplier_id` (nullable), `exchange_company_text`, `notes`.

Constraint: `bank_charges_pkr <= amount_sent_pkr`; rate > 0.

## 7.11 `sales`

`sale_code`, `vehicle_id`, `buyer_id`, `sale_date`, `currency`,
`selling_price`, `exchange_rate_to_tzs`, `selling_price_tzs`,
`discount_tzs` (default 0), `selling_expenses_tzs` (default 0, e.g.
commission), `status` (reserved/completed/cancelled), `notes`.

Partial unique index: one row per `vehicle_id` where status in
(reserved, completed).

## 7.12 `payments`

`payment_code` (unique; imported references kept), `payment_date`,
`direction` (in/out), `payment_type`, `vehicle_id` (nullable),
`container_id` (nullable), `related_type`
(purchase/expense/container/sale/null), `related_id` (nullable),
`counterparty_text`, `supplier_id`/`buyer_id` (nullable), `currency`,
`amount`, `exchange_rate_to_tzs`, `amount_tzs`, `payment_method`,
`reference`, `notes`.

Corrections are made by a reversing payment or an audited edit, never a
silent delete.

## 7.13 `documents`

`entity_type` (vehicle/container/purchase/expense/sale/payment/
investment/supplier), `entity_id`, `storage_path`, `file_name`,
`mime_type`, `size_bytes`, `category` (photo/auction_sheet/inspection/
bl/invoice/receipt/customs/registration/other), `is_primary_photo`,
`uploaded_by`, `created_at`.

All files in a **private** bucket, served by short-lived signed URLs.
Validate MIME type and size server-side.

## 7.14 `audit_logs`

`actor_id`, `action`, `entity_type`, `entity_id`, `before_data`,
`after_data`, `created_at`. Append-only (no update/delete policy).
Implement with triggers on financial tables.

## 7.15 Views and functions

- `v_container_freight` — per-container totals, linked vehicles,
  allocated, unallocated, paid, balance due.
- `v_vehicle_financials` — purchase TZS, expenses TZS, allocated
  freight, landed cost, counted sale value, received, balance, profit,
  margin.
- `v_sale_balances`, `v_supplier_balances`, `v_jpy_wallet`.
- `v_needs_attention` — one row per data problem (section 3.9).
- `dashboard_kpis(from_date, to_date)` — returns all section 3.11
  figures.
- `complete_sale(sale_id)`, `cancel_sale(sale_id)`,
  `reserve_vehicle(...)` — transactional status sync.

------------------------------------------------------------------------

# 8. Module UX

## Layout

- Collapsible left sidebar (desktop), drawer on mobile.
- Top bar: page title, global search (vehicle code, chassis, make/model,
  container, BL number, payment reference, buyer), quick-add menu
  (+ Vehicle, Container, Purchase, Expense, Payment, Sale, Investment),
  user menu.
- Sidebar: Dashboard, Vehicles, Containers, Purchases, Expenses,
  Investment & JPY, Sales, Payments, Buyers, Suppliers, Needs Attention
  (with count badge), Reports, Import, Settings, Audit Log.

## Tables (every list page)

Search, filters, sorting, pagination, column visibility, totals row
(TZS), CSV/Excel export of the filtered rows, row actions. Usable on
small screens (cards or controlled horizontal scroll).

## Forms

- Dropdowns for every list value and for linked records (vehicle,
  container, supplier, buyer), searchable.
- Selecting a vehicle shows its make/model/year/chassis (replaces the
  Excel auto-fill columns).
- Currency + amount + rate inputs show a live preview with the formula,
  e.g. `¥508,480 × 17.5 TZS/JPY = TZS 8,898,400` (illustrative only).
  Rate field hidden/locked to 1 for TZS. Default rate suggested from
  settings or the last rate used, but the owner confirms it.
- "Save and add another" for fast bulk entry.
- Inline validation; clear success/error toasts.

## Vehicle detail page

Tabs: Overview (specs, status, container), Costs (purchase, expenses by
category, allocated freight, landed cost), Sale & Payments (sale,
received, balance, profit/loss, margin), Documents & Photos, Status
Timeline, Audit History. Show expected profit (expected selling price −
landed cost) labelled clearly as an estimate.

## Container detail page

Freight in original currency and TZS, rate, linked vehicles with their
share %, allocated amounts, unallocated amount, payments and balance
due, documents (BL etc.). Add/remove vehicles from here.

## Investment & JPY page

Investment table with all computed columns and totals, plus the JPY
wallet: opening JPY, each conversion (in), each JPY payment (out),
running balance.

## Sales page

Create a sale for a vehicle not already actively sold; select or create
a buyer; set status; see received and balance; record a payment from
the sale; print a sale receipt.

## Reports

Each with date range and filters, printable, CSV and Excel export:

1. Vehicle cost & profit report (per vehicle, all landed-cost parts).
2. Vehicle expense breakdown by category.
3. Container freight & allocation report.
4. Purchase report.
5. Stock (unsold inventory) valuation at landed cost.
6. Sales report.
7. Customer collections & outstanding balances.
8. Supplier outstanding balances.
9. General business expense report (by category/month).
10. Investment & currency exchange report (PKR, JPY, fees).
11. JPY wallet ledger.
12. Cash movement (money in / money out by type and month).
13. Profit & loss summary (sales − landed cost of sold vehicles −
    general expenses).
14. Full workbook export — one `.xlsx` with a sheet per module in the
    same layout as the original workbook, so the owner can always get
    their data back into Excel.

## Settings

Business profile (used on printed reports), default currency,
timezone, indicative rates, list values (section 3.10), long-in-stock
threshold, change password, MFA, backup/export.

------------------------------------------------------------------------

# 9. Financial rules and definitions

These definitions must be identical across dashboard, detail pages,
reports and exports. Every conversion: `amount_tzs = amount × rate`,
or `amount` when currency is TZS. Store the TZS value at save time and
never recompute it from a newer rate.

- **Purchase cost:** sum of vehicle purchases in TZS.
- **Allocated freight:** section 3.2 rule.
- **Individual vehicle expenses:** vehicle-scope expenses in TZS.
- **Landed cost:** purchase cost + allocated freight + individual
  vehicle expenses.
- **Counted sale value:** selling price TZS − discount, for sales with
  status Completed (Reserved and Cancelled count as 0).
- **Vehicle profit/loss:** counted sale value − landed cost −
  selling expenses; only for vehicles with a counted sale.
- **Profit margin:** profit ÷ counted sale value × 100; show "N/A" when
  the denominator is 0.
- **Expected profit:** expected selling price − landed cost to date.
  Always labelled "Estimate".
- **Stock value:** landed cost of vehicles without a counted sale.
- **General business expenses:** general-scope expenses; never part of
  landed cost.
- **Profit after general expenses:** total vehicle profit/loss −
  general business expenses (for the selected period).
- **Cash received / cash paid:** sum of money-in / money-out payments
  in TZS. Never call sales value "cash received".
- **Customer balance:** counted sale value − (customer-sale money in −
  customer-sale money out).
- **Supplier balance:** purchases + vehicle expenses + freight −
  money-out payments of those types.
- **JPY spent:** money-out payments in JPY. **Remaining JPY:** net JPY
  available − JPY spent.
- **Investment fees (PKR equiv.):** bank charges + conversion charges ÷
  JPY-per-PKR rate.
- **Rounding:** store full precision; round to 2 decimals for display
  (0 decimals for TZS and JPY by default, configurable). Document the
  rule in the UI tooltip.
- **Validation:** amounts > 0, rates > 0, share % between 0 and 100.

------------------------------------------------------------------------

# 10. Migrating the existing Excel workbook

The owner will stop using Excel, so the app must import the current
workbook once (and allow re-running safely in a dry-run mode first).

Current workbook contents (at time of writing): 12 vehicles, 3
containers, 12 purchases, 4 investment rows; Individual Expenses, Sales
and Payments are empty. Some rows are incomplete (e.g. missing exchange
rates, a purchase merged from two partly-filled rows).

Import requirements:

- Upload page accepts the `.xlsx`; reads the sheets Vehicles,
  Containers & Shipments, Purchases, Individual Expenses, Investment &
  Currency Exchange, Sales, Payments, Lists (data starts at row 5,
  headers on row 4). Ignore formula/helper columns; recompute
  everything in the app.
- Preview step: show rows to be created per module, mapping of list
  values, and every row with problems (missing rate, unknown vehicle ID,
  etc.). Nothing is written until the owner confirms.
- Keep original IDs (`VEH-0001`, `CONT-1`, `PUR-0001`) as codes.
- Incomplete rows are imported and flagged in Needs Attention instead
  of being dropped (e.g. purchase with no rate → TZS value empty until
  the rate is entered).
- Run the whole import in one transaction; write an audit-log entry.
- After import, the dashboard totals must match the workbook's
  Dashboard sheet for the same data (verify with a test).

------------------------------------------------------------------------

# 11. Design and interaction

- Clean, professional, data-dense dashboard. Neutral/charcoal base with
  one accent color, defined as CSS variables and Tailwind tokens. Light
  and dark mode.
- shadcn/ui as foundation; consistent typography, spacing, radii.
- Numbers right-aligned in tables, tabular figures, currency codes
  shown; negative values clearly marked.
- Visual cue for estimates vs actuals and for items needing attention.
- Subtle motion only; respect `prefers-reduced-motion`.
- Keyboard accessible, visible focus, good contrast, labelled controls.
- Reusable components: KPI card (with definition tooltip), chart card,
  data table + toolbar, filter controls, money display, currency/rate
  input with preview, status badge, empty state, skeleton, confirm
  dialog, file uploader, document gallery, activity/status timeline,
  date-range picker.
- Print stylesheet for reports and receipts.

------------------------------------------------------------------------

# 12. Security, privacy and reliability

- RLS enabled on every table; only an active profile can read/write.
  No anonymous access to any table, view or bucket.
- Server-side session check on every route and action.
- Service role only in server-only code (imports may use it after the
  session is verified).
- Private storage bucket; signed URLs; MIME/size validation.
- Rate-limit login attempts (Supabase Auth settings) and the import
  endpoint.
- Security headers (CSP, frame-ancestors none, etc.).
- Never log passwords, tokens or keys. Avoid leaking SQL errors.
- Idempotency for form submissions (prevent double-saving a payment).
- Backups: enable Supabase daily backups (PITR if the plan allows);
  provide the full workbook export (section 8, report 14) and a
  documented restore procedure. Recommend a weekly export kept in a
  separate cloud account (same advice as the workbook's Start Here
  sheet).

------------------------------------------------------------------------

# 13. Environment configuration

``` env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
NEXT_PUBLIC_SITE_URL=
```

- Never prefix secrets with `NEXT_PUBLIC_`.
- Add `.env.example` with placeholders; do not commit `.env` files.
- All schema, constraints, indexes, views, functions, triggers and RLS
  policies live in `supabase/migrations`.
- `seed.sql` seeds lookup lists and categories only (plus optional
  clearly-marked demo data for local development). No fake business
  details.

------------------------------------------------------------------------

# 14. Testing

Use Vitest for unit/integration tests and Playwright for end-to-end.

**Unit:** currency conversion and rounding; freight allocation (equal
split, manual shares, shares > 100%, vehicle added/removed); landed
cost; profit, margin (N/A case); sale counted value by status; customer
and supplier balances; investment computations and JPY wallet; expense
scope derivation; Zod schemas.

**Integration:** RLS denies anonymous access to every table; vehicle +
container + purchase + expense persist with stored TZS values; changing
a default rate does not change old rows; one active sale per vehicle;
complete/cancel sale syncs vehicle status; payments update balances;
Needs Attention detects each problem type; audit log written.

**Workbook parity:** import the real workbook and assert dashboard KPIs
equal the values the Excel Dashboard computes for the same data.

**End-to-end:** login/logout; add container and vehicles and see freight
split; add purchase in JPY; add vehicle and general expenses; record
investment and see JPY balance; create reserved then completed sale;
record two instalments; dashboard figures update; export a report;
unauthenticated user is redirected and cannot reach any data or file.

------------------------------------------------------------------------

# 15. Implementation phases and acceptance criteria

Implement each phase, run lint/typecheck/tests/build, keep the app
working.

## Phase 0 — Foundation

Scaffold Next.js + TypeScript, Tailwind, shadcn/ui, lint/format,
Supabase helpers, `.env.example`, design tokens, protected app shell,
README.

*Acceptance:* app starts; typecheck/lint pass; no secrets committed.

## Phase 1 — Database, auth, security

Migrations for all tables, lookups, constraints, indexes, RLS, audit
triggers; owner login, logout, password reset; seed lists.

*Acceptance:* unauthenticated access to pages and data is impossible;
migrations apply to a clean project.

## Phase 2 — Vehicles, containers, purchases

CRUD, status history, freight allocation view, purchase entry with
rates, vehicle detail with landed cost, documents/photos upload.

*Acceptance:* freight splits correctly (equal and manual);
landed cost per vehicle correct; documents private.

## Phase 3 — Expenses, investment & JPY wallet, suppliers

Vehicle and general expenses with scope rules and categories;
investment entries and JPY ledger; supplier directory.

*Acceptance:* general expenses never enter landed cost; investment
figures and remaining JPY match the workbook formulas.

## Phase 4 — Sales, payments, buyers, balances

Sales with statuses and transactional vehicle status sync; payments
ledger linked to records; customer and supplier balances; receipts.

*Acceptance:* a vehicle cannot have two active sales; balances correct;
reserved/cancelled sales not counted.

## Phase 5 — Dashboard, Needs Attention, reports

All section 3.11 KPIs and charts with date filters; Needs Attention
panel; all reports with CSV/Excel/print.

*Acceptance:* dashboard uses only database data; definitions match
section 9; reports respect filters.

## Phase 6 — Excel import, polish, launch

Workbook import with preview; full workbook export; settings; audit log
viewer; responsive/accessibility pass; security review; backup docs;
full test suite.

*Acceptance:* the owner's current workbook imports and dashboard totals
match; owner can run the business without Excel.

------------------------------------------------------------------------

# 16. Claude Code working instructions

1. **Inspect before changing.** Read the repository and package files
   first.
2. **Plan before coding.** Short checklist per phase.
3. **Do not destroy working code.**
4. **No fake demo.** Dashboard figures and tables use real Supabase
   data; unfinished features are clearly labelled as pending.
5. **No fake business content.** Neutral placeholders for business
   name, logo and contact details; configurable in settings.
6. **No security shortcuts.** RLS and server-side checks are mandatory.
7. **Financial correctness is mandatory.** Centralize calculations in
   SQL views/functions; decimal-safe math; test before relying on
   dashboard metrics.
8. **Match the workbook.** Reproduce every workbook calculation and
   check; where the app improves on Excel (linked payments, derived
   payment status, unlimited vehicles per container), document it.
9. **Use migrations** for every schema change.
10. **Reusable components;** no copy-pasted forms or tables.
11. **Proper states** on every data page.
12. **Accessibility and restrained motion.**
13. **No dead controls.**
14. **Keep README and docs updated.**
15. **Run checks after each phase** and fix failures before moving on.
16. **Summarize each milestone:** files changed, migrations, features,
    tests run, known limitations, next step.
17. **Ask only when a business decision truly blocks you;** otherwise
    use configurable defaults. Do not invent tax, legal or financial
    facts.
18. **Do not silently skip requirements.**
19. **Keep the app runnable.**

## First response expected from Claude

After inspecting the repository: a concise assessment, the plan mapped
to the phases above, any genuinely blocking questions, and the first
phase to implement. Then begin Phase 0 in manageable increments.

------------------------------------------------------------------------

# 17. Business decisions to confirm with the owner

Use configurable settings or placeholders until confirmed:

- Business name, logo and details for printed reports/receipts.
- Whether discounts and selling expenses (commission, etc.) are used on
  sales.
- Whether sales are ever in a currency other than TZS.
- Whether Reserved sales take deposits (recorded as customer payments).
- Whether a vehicle can have more than one purchase record.
- Default freight split rule if not equal (e.g. by vehicle value).
- Rounding/display precision per currency.
- Whether general business expenses should be shown per month only or
  also allocated for reporting (never into landed cost).
- Fiscal year start and reporting timezone.
- Whether a read-only accountant login will be needed later.
- Tax, duty and accounting treatment, confirmed by a qualified local
  accountant.

------------------------------------------------------------------------

# 18. Definition of done

- Only the owner can sign in; no data or file is reachable without a
  session.
- Vehicles, containers, purchases, expenses, investments, sales,
  payments, buyers and suppliers are fully manageable.
- Container freight is split across vehicles automatically and fully
  allocated.
- Landed cost and profit/loss per vehicle and business-wide are correct.
- PKR → JPY investment, fees and remaining JPY balance are tracked.
- JPY, USD, PKR and TZS amounts keep their original value and actual
  rate; history is never recalculated.
- Vehicle costs and general business expenses stay separate.
- Customer and supplier outstanding balances are correct.
- Needs Attention shows 0 for clean data and explains every problem.
- Every Excel dashboard figure and chart exists in the app.
- The existing workbook imports successfully and totals match.
- Reports can be filtered, printed and exported (CSV/Excel), including a
  full workbook export.
- RLS, server-side checks, audit logging and backups are in place.
- Critical workflows have automated tests; setup, deployment and backup
  are documented.

**Final product standard:** a secure, fast, trustworthy owner dashboard
that fully replaces the Excel tracker and gives a clear, accurate view
of vehicles, investment, currency, costs, collections, balances and
actual profit.
