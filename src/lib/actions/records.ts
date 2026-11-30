'use server'

import { tx, query, type Queryable } from '@/lib/db'
import { PAYMENT_TYPES, STATUS } from '@/lib/constants'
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
import { mutate, saveRow, simpleMutate, UserError, isUuid, type ActionResult } from './helpers'

type Saved = { id: string; code?: string }
const idOrNull = (id: unknown) => (isUuid(id) ? id : null)


/** Reserved / Sold are driven by sales so the vehicle and its sale never disagree. */
async function assertStatusAllowed(q: Queryable, vehicleId: string | null, status: string) {
  const sale = vehicleId
    ? (
        await q.query<{ status: string }>(
          `select status from sales where vehicle_id = $1 and status in ('reserved','completed') and archived_at is null`,
          [vehicleId],
        )
      )[0]
    : undefined
  const expected = sale ? (sale.status === 'completed' ? STATUS.sold : STATUS.reserved) : null
  if (expected && status !== expected)
    throw new UserError(`This vehicle has an active ${sale!.status} sale, so its status stays "${expected}". Cancel the sale to change it.`)
  if (!expected && (status === STATUS.sold || status === STATUS.reserved))
    throw new UserError('Record a sale to mark a vehicle Reserved or Sold.')
}

// ---------------------------------------------------------------------------
// Vehicles
// ---------------------------------------------------------------------------
export async function saveVehicle(id: string | null, input: unknown): Promise<ActionResult<Saved>> {
  return mutate(
    vehicleSchema,
    input,
    async (d, user) =>
      tx(user.id, async q => {
        const status = await q.query(`select 1 from vehicle_statuses where name = $1`, [d.status])
        if (!status[0]) throw new UserError('Unknown status')
        await assertStatusAllowed(q, idOrNull(id), d.status)
        return saveRow(q, 'vehicles', idOrNull(id), d)
      }),
    { message: id ? 'Vehicle updated' : 'Vehicle added' },
  )
}

export async function setVehicleStatus(id: string, status: string, note?: string) {
  return simpleMutate(async user =>
    tx(user.id, async q => {
      await assertStatusAllowed(q, id, status)
      if (note) await q.query(`select set_config('app.status_note', $1, true)`, [note.slice(0, 500)])
      const rows = await q.query(
        `update vehicles set status = $2 where id = $1 and archived_at is null and exists (select 1 from vehicle_statuses where name = $2) returning id`,
        [id, status],
      )
      if (!rows[0]) throw new UserError('Could not update status')
      return { id }
    }),
  'Status updated')
}

export async function archiveVehicle(id: string) {
  return simpleMutate(async user =>
    tx(user.id, async q => {
      const sale = await q.query(
        `select 1 from sales where vehicle_id = $1 and status in ('reserved','completed') and archived_at is null`,
        [id],
      )
      if (sale[0]) throw new UserError('Cancel or archive the active sale of this vehicle first.')
      await q.query(`update vehicle_purchases set archived_at = now() where vehicle_id = $1 and archived_at is null`, [id])
      await q.query(`update expenses set archived_at = now() where vehicle_id = $1 and archived_at is null`, [id])
      await q.query(`update sales set archived_at = now() where vehicle_id = $1 and archived_at is null`, [id])
      const rows = await q.query(`update vehicles set archived_at = now() where id = $1 and archived_at is null returning id`, [id])
      if (!rows[0]) throw new UserError('Vehicle not found')
      return { id }
    }),
  'Vehicle archived')
}

// ---------------------------------------------------------------------------
// Containers
// ---------------------------------------------------------------------------
export async function saveContainer(
  id: string | null,
  input: unknown,
  vehicleIds?: string[],
): Promise<ActionResult<Saved>> {
  return mutate(
    containerSchema,
    input,
    async ({ currency, ...d }, user) =>
      tx(user.id, async q => {
        const saved = await saveRow(q, 'containers', idOrNull(id), {
          ...d,
          freight_currency: d.freight_amount ? currency : currency || null,
        })
        if (vehicleIds) {
          const ids = vehicleIds.filter(isUuid)
          await q.query(
            `update vehicles set container_id = null, freight_share_pct = null
              where container_id = $1 and not (id = any($2::uuid[]))`,
            [saved.id, ids],
          )
          if (ids.length)
            await q.query(`update vehicles set container_id = $1 where id = any($2::uuid[]) and archived_at is null`, [
              saved.id,
              ids,
            ])
        }
        return saved
      }),
    { message: id ? 'Container updated' : 'Container added' },
  )
}

export async function setFreightShares(containerId: string, shares: { id: string; pct: string | null }[]) {
  return simpleMutate(async user =>
    tx(user.id, async q => {
      let total = 0
      for (const s of shares) {
        const pct = s.pct && s.pct.trim() !== '' ? Number(s.pct) : null
        if (pct !== null && (!Number.isFinite(pct) || pct < 0 || pct > 100))
          throw new UserError('Shares must be between 0 and 100')
        total += pct ?? 0
      }
      if (total > 100.0001) throw new UserError(`Shares add up to ${total}% — they cannot exceed 100%.`)
      for (const s of shares) {
        if (!isUuid(s.id)) continue
        const pct = s.pct && s.pct.trim() !== '' ? s.pct.trim() : null
        await q.query(`update vehicles set freight_share_pct = $2 where id = $1 and container_id = $3`, [
          s.id,
          pct,
          containerId,
        ])
      }
      return { id: containerId }
    }),
  'Freight shares saved')
}

export async function archiveContainer(id: string) {
  return simpleMutate(async user =>
    tx(user.id, async q => {
      await q.query(`update vehicles set container_id = null, freight_share_pct = null where container_id = $1`, [id])
      const rows = await q.query(`update containers set archived_at = now() where id = $1 and archived_at is null returning id`, [id])
      if (!rows[0]) throw new UserError('Container not found')
      return { id }
    }),
  'Container archived')
}

// ---------------------------------------------------------------------------
// Purchases / expenses / investments
// ---------------------------------------------------------------------------
export async function savePurchase(id: string | null, input: unknown): Promise<ActionResult<Saved>> {
  return mutate(purchaseSchema, input, async (d, user) => tx(user.id, q => saveRow(q, 'vehicle_purchases', idOrNull(id), d)), {
    message: id ? 'Purchase updated' : 'Purchase recorded',
  })
}

export async function saveExpense(id: string | null, input: unknown): Promise<ActionResult<Saved>> {
  return mutate(
    expenseSchema,
    input,
    async (d, user) =>
      tx(user.id, async q => {
        const [cat] = await q.query<{ type: string }>(`select type from expense_categories where id = $1`, [d.category_id])
        if (!cat) throw new UserError('Unknown category')
        if (cat.type === 'vehicle' && !d.vehicle_id) throw new UserError('This category is a vehicle cost — select the vehicle.')
        if (cat.type === 'general' && d.vehicle_id)
          throw new UserError('General business expenses are not linked to a vehicle. Choose a vehicle category instead.')
        return saveRow(q, 'expenses', idOrNull(id), d)
      }),
    { message: id ? 'Expense updated' : 'Expense recorded' },
  )
}

export async function saveInvestment(id: string | null, input: unknown): Promise<ActionResult<Saved>> {
  return mutate(investmentSchema, input, async (d, user) => tx(user.id, q => saveRow(q, 'investments', idOrNull(id), d)), {
    message: id ? 'Investment updated' : 'Investment recorded',
  })
}

const ARCHIVABLE = {
  purchase: 'vehicle_purchases',
  expense: 'expenses',
  investment: 'investments',
  payment: 'payments',
  buyer: 'buyers',
  supplier: 'suppliers',
} as const

export async function archiveRecord(kind: keyof typeof ARCHIVABLE, id: string) {
  const table = ARCHIVABLE[kind]
  return simpleMutate(async user =>
    tx(user.id, async q => {
      if (!table) throw new UserError('Unknown record')
      const rows = await q.query(`update ${table} set archived_at = now() where id = $1 and archived_at is null returning id`, [id])
      if (!rows[0]) throw new UserError('Record not found')
      return { id }
    }),
  'Archived')
}

// ---------------------------------------------------------------------------
// Sales — vehicle status kept in sync in the same transaction
// ---------------------------------------------------------------------------
async function syncVehicleForSale(q: Queryable, vehicleId: string, status: string, previous: string | null) {
  const target =
    status === 'completed' ? STATUS.sold : status === 'reserved' ? STATUS.reserved : previous || STATUS.ready
  await q.query(`update vehicles set status = $2 where id = $1`, [vehicleId, target])
}

export async function saveSale(id: string | null, input: unknown): Promise<ActionResult<Saved>> {
  return mutate(
    saleSchema,
    input,
    async ({ new_buyer_name, new_buyer_phone, ...d }, user) =>
      tx(user.id, async q => {
        let buyerId = d.buyer_id
        if (!buyerId && new_buyer_name) {
          const [b] = await q.query<{ id: string }>(
            `insert into buyers (full_name, phone) values ($1, $2) returning id`,
            [new_buyer_name, new_buyer_phone],
          )
          buyerId = b.id
        }
        const [vehicle] = await q.query<{ status: string }>(
          `select status from vehicles where id = $1 and archived_at is null`,
          [d.vehicle_id],
        )
        if (!vehicle) throw new UserError('Vehicle not found')

        const existingId = idOrNull(id)
        if (existingId) {
          const [old] = await q.query<{ vehicle_id: string; status: string; previous_vehicle_status: string | null }>(
            `select vehicle_id, status, previous_vehicle_status from sales where id = $1 and archived_at is null`,
            [existingId],
          )
          if (!old) throw new UserError('Sale not found')
          if (old.vehicle_id !== d.vehicle_id) throw new UserError('The vehicle of an existing sale cannot be changed. Cancel it and create a new sale.')
          const saved = await saveRow(q, 'sales', existingId, { ...d, buyer_id: buyerId })
          if (old.status !== d.status) await syncVehicleForSale(q, d.vehicle_id, d.status, old.previous_vehicle_status)
          return saved
        }
        const previous = [STATUS.sold, STATUS.reserved].includes(vehicle.status as 'Sold') ? STATUS.ready : vehicle.status
        const saved = await saveRow(q, 'sales', null, { ...d, buyer_id: buyerId, previous_vehicle_status: previous })
        if (d.status !== 'cancelled') await syncVehicleForSale(q, d.vehicle_id, d.status, previous)
        return saved
      }),
    { message: id ? 'Sale updated' : 'Sale recorded' },
  )
}

export async function setSaleStatus(id: string, status: 'reserved' | 'completed' | 'cancelled') {
  return simpleMutate(async user =>
    tx(user.id, async q => {
      const [s] = await q.query<{ vehicle_id: string; status: string; previous_vehicle_status: string | null }>(
        `select vehicle_id, status, previous_vehicle_status from sales where id = $1 and archived_at is null`,
        [id],
      )
      if (!s) throw new UserError('Sale not found')
      if (s.status === status) return { id }
      await q.query(`update sales set status = $2 where id = $1`, [id, status])
      await syncVehicleForSale(q, s.vehicle_id, status, s.previous_vehicle_status)
      return { id }
    }),
  status === 'completed' ? 'Sale completed — vehicle marked Sold' : status === 'cancelled' ? 'Sale cancelled' : 'Vehicle reserved')
}

export async function archiveSale(id: string) {
  return simpleMutate(async user =>
    tx(user.id, async q => {
      const [s] = await q.query<{ vehicle_id: string; status: string; previous_vehicle_status: string | null }>(
        `update sales set archived_at = now() where id = $1 and archived_at is null
         returning vehicle_id, status, previous_vehicle_status`,
        [id],
      )
      if (!s) throw new UserError('Sale not found')
      if (s.status !== 'cancelled') await syncVehicleForSale(q, s.vehicle_id, 'cancelled', s.previous_vehicle_status)
      return { id }
    }),
  'Sale archived')
}

// ---------------------------------------------------------------------------
// Payments — linked to the record they settle
// ---------------------------------------------------------------------------
export async function savePayment(id: string | null, input: unknown): Promise<ActionResult<Saved>> {
  return mutate(
    paymentSchema,
    input,
    async (d, user) =>
      tx(user.id, async q => {
        const type = PAYMENT_TYPES.find(t => t.value === d.payment_type)!
        const relatedType = d.related_id ? type.related : null
        const row: Record<string, unknown> = { ...d, related_type: relatedType, related_id: relatedType ? d.related_id : null }

        if (relatedType && d.related_id) {
          // Fill links from the related record so totals always attach correctly.
          if (relatedType === 'purchase') {
            const [r] = await q.query(`select vehicle_id, supplier_id from vehicle_purchases where id = $1 and archived_at is null`, [d.related_id])
            if (!r) throw new UserError('Selected purchase not found')
            Object.assign(row, { vehicle_id: r.vehicle_id, supplier_id: d.supplier_id ?? r.supplier_id })
          } else if (relatedType === 'expense') {
            const [r] = await q.query(`select vehicle_id, supplier_id from expenses where id = $1 and archived_at is null`, [d.related_id])
            if (!r) throw new UserError('Selected expense not found')
            Object.assign(row, { vehicle_id: r.vehicle_id, supplier_id: d.supplier_id ?? r.supplier_id })
          } else if (relatedType === 'container') {
            const [r] = await q.query(`select id, supplier_id from containers where id = $1 and archived_at is null`, [d.related_id])
            if (!r) throw new UserError('Selected container not found')
            Object.assign(row, { container_id: r.id, supplier_id: d.supplier_id ?? r.supplier_id })
          } else if (relatedType === 'sale') {
            const [r] = await q.query(`select vehicle_id, buyer_id from sales where id = $1 and archived_at is null`, [d.related_id])
            if (!r) throw new UserError('Selected sale not found')
            Object.assign(row, { vehicle_id: r.vehicle_id, buyer_id: r.buyer_id })
          }
        }
        return saveRow(q, 'payments', idOrNull(id), row)
      }),
    { message: id ? 'Payment updated' : 'Payment recorded' },
  )
}

// ---------------------------------------------------------------------------
// Buyers / suppliers
// ---------------------------------------------------------------------------
export async function saveBuyer(id: string | null, input: unknown): Promise<ActionResult<Saved>> {
  return mutate(buyerSchema, input, async (d, user) => tx(user.id, q => saveRow(q, 'buyers', idOrNull(id), d)), {
    message: id ? 'Buyer updated' : 'Buyer added',
  })
}

export async function saveSupplier(id: string | null, input: unknown): Promise<ActionResult<Saved>> {
  return mutate(supplierSchema, input, async (d, user) => tx(user.id, q => saveRow(q, 'suppliers', idOrNull(id), d)), {
    message: id ? 'Supplier updated' : 'Supplier added',
  })
}

// ---------------------------------------------------------------------------
// Global search (command palette)
// ---------------------------------------------------------------------------
export type SearchHit = { kind: string; id: string; code: string; title: string; subtitle: string; href: string }

export async function searchAll(term: string): Promise<SearchHit[]> {
  const { requireUser } = await import('@/lib/auth/session')
  await requireUser()
  const t = term.trim()
  if (t.length < 1) return []
  const like = `%${t.replace(/[%_\\]/g, m => '\\' + m)}%`
  return query<SearchHit>(
    `select * from (
      select 'vehicle' kind, id::text, code, trim(make || ' ' || model || coalesce(' ' || year, '')) title,
             concat_ws(' · ', status, chassis_number, registration_number) subtitle, '/vehicles/' || id href, 1 o
        from vehicles where archived_at is null and (code ilike $1 or make ilike $1 or model ilike $1
          or chassis_number ilike $1 or registration_number ilike $1 or (make || ' ' || model) ilike $1)
      union all
      select 'container', id::text, code, coalesce(shipping_company, 'Container'), concat_ws(' · ', 'BL ' || bl_number, container_ref),
             '/containers/' || id, 2
        from containers where archived_at is null and (code ilike $1 or bl_number ilike $1 or container_ref ilike $1 or shipping_company ilike $1)
      union all
      select 'sale', s.id::text, s.code, coalesce(b.full_name, 'Sale'), v.code || ' ' || v.make || ' ' || v.model, '/sales/' || s.id, 3
        from sales s join vehicles v on v.id = s.vehicle_id left join buyers b on b.id = s.buyer_id
        where s.archived_at is null and (s.code ilike $1 or b.full_name ilike $1)
      union all
      select 'buyer', id::text, code, full_name, concat_ws(' · ', phone, email), '/buyers/' || id, 4
        from buyers where archived_at is null and (code ilike $1 or full_name ilike $1 or phone ilike $1 or email ilike $1)
      union all
      select 'supplier', id::text, code, name, concat_ws(' · ', supplier_type, country), '/suppliers/' || id, 5
        from suppliers where archived_at is null and (code ilike $1 or name ilike $1 or contact_person ilike $1)
      union all
      select 'payment', id::text, code, coalesce(counterparty, replace(payment_type, '_', ' ')), concat_ws(' · ', reference, currency || ' ' || amount),
             '/payments?q=' || code, 6
        from payments where archived_at is null and (code ilike $1 or reference ilike $1 or counterparty ilike $1)
      union all
      select 'purchase', id::text, code, coalesce(seller_text, 'Purchase'), currency || ' ' || amount, '/purchases?q=' || code, 7
        from vehicle_purchases where archived_at is null and (code ilike $1 or seller_text ilike $1)
      union all
      select 'expense', id::text, code, coalesce(description, 'Expense'), currency || ' ' || amount, '/expenses?q=' || code, 8
        from expenses where archived_at is null and (code ilike $1 or description ilike $1 or payee ilike $1)
    ) x order by o, code limit 30`,
    [like],
  )
}
