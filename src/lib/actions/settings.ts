'use server'

import { tx } from '@/lib/db'
import { categorySchema, lookupSchema, settingsSchema, statusSchema } from '@/lib/validations'
import { mutate, simpleMutate, UserError } from './helpers'

export async function saveSettings(input: unknown) {
  return mutate(
    settingsSchema,
    input,
    async (d, user) =>
      tx(user.id, async q => {
        const rates: Record<string, string> = {}
        if (d.rate_JPY) rates.JPY = d.rate_JPY
        if (d.rate_USD) rates.USD = d.rate_USD
        if (d.rate_PKR_JPY) rates.PKR_JPY = d.rate_PKR_JPY
        await q.query(
          `update business_settings set business_name = $1, address = $2, phone = $3, email = $4, timezone = $5,
                  long_in_stock_days = $6, default_rates = $7::jsonb, updated_at = now() where id = 1`,
          [d.business_name, d.address, d.phone, d.email, d.timezone, d.long_in_stock_days, JSON.stringify(rates)],
        )
        await q.query(
          `insert into audit_logs (actor_id, action, entity_type, after_data) values ($1, 'update', 'business_settings', $2::jsonb)`,
          [user.id, JSON.stringify({ ...d })],
        )
        return { id: '1' }
      }),
    { message: 'Settings saved' },
  )
}

// Expense categories ---------------------------------------------------------
export async function saveCategory(id: string | null, input: unknown) {
  return mutate(
    categorySchema,
    input,
    async (d, user) =>
      tx(user.id, async q => {
        if (id) {
          const [c] = await q.query<{ type: string; used: number }>(
            `select type, (select count(*)::int from expenses e where e.category_id = c.id) used from expense_categories c where id = $1`,
            [id],
          )
          if (!c) throw new UserError('Category not found')
          if (c.used > 0 && c.type !== d.type)
            throw new UserError('This type is already used, so you cannot switch it between car cost and office cost.')
          await q.query(`update expense_categories set name = $2, type = $3 where id = $1`, [id, d.name, d.type])
          return { id }
        }
        const [row] = await q.query<{ id: string }>(
          `insert into expense_categories (name, type, sort) values ($1, $2, (select coalesce(max(sort),0)+1 from expense_categories)) returning id`,
          [d.name, d.type],
        )
        return row
      }),
    { message: id ? 'Category updated' : 'Category added' },
  )
}

export async function toggleCategory(id: string, active: boolean) {
  return simpleMutate(async user =>
    tx(user.id, async q => {
      await q.query(`update expense_categories set is_active = $2 where id = $1`, [id, active])
      return { id }
    }),
  active ? 'Category activated' : 'Category hidden')
}

export async function deleteCategory(id: string) {
  return simpleMutate(async user =>
    tx(user.id, async q => {
      const [c] = await q.query<{ used: number; is_system: boolean }>(
        `select is_system, (select count(*)::int from expenses e where e.category_id = $1) used from expense_categories where id = $1`,
        [id],
      )
      if (!c) throw new UserError('Category not found')
      if (c.used > 0) throw new UserError('This category is used by expenses. Hide it instead.')
      await q.query(`delete from expense_categories where id = $1`, [id])
      return { id }
    }),
  'Category removed')
}

// Vehicle statuses -----------------------------------------------------------
export async function saveStatus(originalName: string | null, input: unknown) {
  return mutate(
    statusSchema,
    input,
    async (d, user) =>
      tx(user.id, async q => {
        if (originalName) {
          const [s] = await q.query<{ is_system: boolean }>(`select is_system from vehicle_statuses where name = $1`, [originalName])
          if (!s) throw new UserError('Status not found')
          if (s.is_system && d.name !== originalName) throw new UserError('Built-in statuses cannot be renamed.')
          await q.query(`update vehicle_statuses set name = $2, is_in_transit = $3, color = $4 where name = $1`, [
            originalName,
            d.name,
            d.is_in_transit,
            d.color,
          ])
          return { id: d.name }
        }
        await q.query(
          `insert into vehicle_statuses (name, is_in_transit, color, sort)
           values ($1, $2, $3, (select coalesce(max(sort) filter (where sort < 99), 0) + 1 from vehicle_statuses))`,
          [d.name, d.is_in_transit, d.color],
        )
        return { id: d.name }
      }),
    { message: originalName ? 'Status updated' : 'Status added' },
  )
}

export async function moveStatus(name: string, direction: -1 | 1) {
  return simpleMutate(async user =>
    tx(user.id, async q => {
      const rows = await q.query<{ name: string; sort: number }>(`select name, sort from vehicle_statuses where sort < 99 order by sort, name`)
      const i = rows.findIndex(r => r.name === name)
      const j = i + direction
      if (i < 0 || j < 0 || j >= rows.length) return { id: name }
      ;[rows[i], rows[j]] = [rows[j], rows[i]]
      for (let k = 0; k < rows.length; k++) await q.query(`update vehicle_statuses set sort = $2 where name = $1`, [rows[k].name, k + 1])
      return { id: name }
    }),
  )
}

export async function deleteStatus(name: string) {
  return simpleMutate(async user =>
    tx(user.id, async q => {
      const [s] = await q.query<{ is_system: boolean; used: number }>(
        `select is_system, (select count(*)::int from vehicles v where v.status = $1) used from vehicle_statuses where name = $1`,
        [name],
      )
      if (!s) throw new UserError('Status not found')
      if (s.is_system) throw new UserError('Built-in statuses cannot be removed.')
      if (s.used > 0) throw new UserError('Some cars have this status. Move them to another status first.')
      await q.query(`delete from vehicle_statuses where name = $1`, [name])
      return { id: name }
    }),
  'Status removed')
}

// Simple lists ---------------------------------------------------------------
export async function addLookup(input: unknown) {
  return mutate(lookupSchema, input, async (d, user) =>
    tx(user.id, async q => {
      const [row] = await q.query<{ id: string }>(
        `insert into lookups (kind, value, sort) values ($1, $2, (select coalesce(max(sort),0)+1 from lookups where kind = $1)) returning id`,
        [d.kind, d.value],
      )
      return row
    }),
  { message: 'Added' })
}

export async function toggleLookup(id: string, active: boolean) {
  return simpleMutate(async user =>
    tx(user.id, async q => {
      await q.query(`update lookups set is_active = $2 where id = $1`, [id, active])
      return { id }
    }),
  )
}

export async function deleteLookup(id: string) {
  return simpleMutate(async user =>
    tx(user.id, async q => {
      const [l] = await q.query<{ kind: string; value: string; is_system: boolean }>(`select kind, value, is_system from lookups where id = $1`, [id])
      if (!l) throw new UserError('Not found')
      if (l.is_system) throw new UserError('Built-in values can be hidden but not removed.')
      const usage: Record<string, string> = {
        vehicle_source: `select count(*)::int n from vehicles where source = $1`,
        payment_method: `select count(*)::int n from payments where method = $1`,
        supplier_type: `select count(*)::int n from suppliers where supplier_type = $1`,
        purchase_source: `select count(*)::int n from vehicle_purchases where purchase_source = $1`,
      }
      const [u] = await q.query<{ n: number }>(usage[l.kind], [l.value])
      if (u.n > 0) throw new UserError('This value is in use. Hide it instead.')
      await q.query(`delete from lookups where id = $1`, [id])
      return { id }
    }),
  'Removed')
}
