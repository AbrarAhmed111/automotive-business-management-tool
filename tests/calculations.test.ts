import { describe, it, expect, beforeAll } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import path from 'node:path'

/*
 * Runs the real migrations on an in-memory PGlite database and checks every
 * money rule the dashboard relies on.
 */
let db: PGlite
const q = async <T = Record<string, string>>(sql: string, params: unknown[] = []) =>
  (await db.query<T>(sql, params)).rows
const one = async <T = Record<string, string>>(sql: string, params: unknown[] = []) => (await q<T>(sql, params))[0]
const n = (v: unknown) => Number(v)

beforeAll(async () => {
  db = new PGlite({ parsers: { 1700: (v: string) => v } })
  const dir = path.resolve(__dirname, '..', 'supabase', 'migrations')
  for (const f of fs.readdirSync(dir).sort()) {
    const sql = fs.readFileSync(path.join(dir, f), 'utf8')
    if (!sql.startsWith('-- @supabase-only')) await db.exec(sql)
  }
}, 60_000)

async function vehicle(extra: Record<string, unknown> = {}) {
  const cols = ['make', 'model', ...Object.keys(extra)]
  const vals = ['TOYOTA', 'TEST', ...Object.values(extra)]
  const r = await one<{ id: string; code: string }>(
    `insert into vehicles (${cols.join(',')}) values (${cols.map((_, i) => `$${i + 1}`).join(',')}) returning id, code`,
    vals,
  )
  return r
}
const category = async (name: string) => (await one<{ id: string }>(`select id from expense_categories where name = $1`, [name])).id

describe('codes', () => {
  it('generates sequential human-readable codes', async () => {
    const a = await vehicle()
    const b = await vehicle()
    expect(a.code).toMatch(/^VEH-\d{4}$/)
    expect(Number(b.code.slice(4))).toBe(Number(a.code.slice(4)) + 1)
  })
})

describe('currency conversion', () => {
  it('stores TZS at the row rate and never recalculates', async () => {
    const v = await vehicle()
    const p = await one(`insert into vehicle_purchases (vehicle_id, currency, amount, rate) values ($1,'JPY',508480,17.5) returning amount_tzs`, [v.id])
    expect(n(p.amount_tzs)).toBe(8898400)
    await q(`update business_settings set default_rates = '{"JPY":"20"}'`)
    const again = await one(`select amount_tzs from vehicle_purchases where vehicle_id = $1`, [v.id])
    expect(n(again.amount_tzs)).toBe(8898400)
  })
  it('TZS rows ignore the rate; missing rate gives no TZS value', async () => {
    const v = await vehicle()
    const cat = await category('RIKSO')
    const t = await one(`insert into expenses (vehicle_id, category_id, currency, amount) values ($1,$2,'TZS',150000) returning amount_tzs`, [v.id, cat])
    expect(n(t.amount_tzs)).toBe(150000)
    const m = await one(`insert into expenses (vehicle_id, category_id, currency, amount) values ($1,$2,'USD',100) returning amount_tzs`, [v.id, cat])
    expect(m.amount_tzs).toBeNull()
  })
})

describe('container freight allocation', () => {
  it('splits equally, honours manual shares and allocates 100%', async () => {
    const c = await one<{ id: string }>(`insert into containers (freight_amount, freight_currency, rate) values (800000,'JPY',17.5) returning id`)
    const a = await vehicle({ container_id: c.id, freight_share_pct: 40 })
    const b = await vehicle({ container_id: c.id })
    const d = await vehicle({ container_id: c.id })
    const e = await vehicle({ container_id: c.id })
    const f = Object.fromEntries(
      (await q<{ vehicle_id: string; freight_tzs: string }>(`select vehicle_id, freight_tzs from v_vehicle_freight where container_id = $1`, [c.id])).map(r => [r.vehicle_id, n(r.freight_tzs)]),
    )
    expect(f[a.id]).toBe(5600000) // 14,000,000 × 40%
    for (const x of [b, d, e]) expect(f[x.id]).toBeCloseTo(2800000, 4) // remaining 60% / 3
    const vc = await one(`select allocated_tzs, unallocated_tzs, vehicle_count from v_containers where id = $1`, [c.id])
    expect(n(vc.allocated_tzs)).toBeCloseTo(14000000, 4)
    expect(Math.abs(n(vc.unallocated_tzs))).toBeLessThan(0.01)
    expect(n(vc.vehicle_count)).toBe(4)
  })
  it('flags shares above 100%', async () => {
    const c = await one<{ id: string; code: string }>(`insert into containers (freight_amount, freight_currency) values (1000,'TZS') returning id, code`)
    await vehicle({ container_id: c.id, freight_share_pct: 70 })
    await vehicle({ container_id: c.id, freight_share_pct: 50 })
    const issue = await one(`select message from v_needs_attention where entity_id = $1 and message like '%over 100%%'`, [c.id])
    expect(issue).toBeTruthy()
  })
})

describe('landed cost, sale and profit', () => {
  it('computes landed cost, counted sale, balance, profit and margin', async () => {
    const c = await one<{ id: string }>(`insert into containers (freight_amount, freight_currency) values (2000000,'TZS') returning id`)
    const v = await vehicle({ container_id: c.id })
    await q(`insert into vehicle_purchases (vehicle_id, currency, amount) values ($1,'TZS',10000000)`, [v.id])
    await q(`insert into expenses (vehicle_id, category_id, currency, amount) values ($1,$2,'TZS',500000)`, [v.id, await category('Port Charges')])
    const s = await one<{ id: string }>(
      `insert into sales (vehicle_id, price, discount_tzs, selling_expenses_tzs, status) values ($1, 15000000, 500000, 200000, 'completed') returning id`,
      [v.id],
    )
    await q(`insert into payments (payment_date, direction, payment_type, related_type, related_id, vehicle_id, currency, amount) values (current_date,'in','customer_sale','sale',$1,$2,'TZS',4000000)`, [s.id, v.id])
    await q(`insert into payments (payment_date, direction, payment_type, related_type, related_id, vehicle_id, currency, amount) values (current_date,'in','customer_sale','sale',$1,$2,'TZS',1000000)`, [s.id, v.id])
    const r = await one(`select * from v_vehicles where id = $1`, [v.id])
    expect(n(r.landed_cost_tzs)).toBe(12500000)
    expect(n(r.sale_value_tzs)).toBe(14500000) // price − discount
    expect(n(r.received_tzs)).toBe(5000000)
    expect(n(r.balance_tzs)).toBe(9500000)
    expect(n(r.profit_tzs)).toBe(1800000) // 14.5M − 0.2M − 12.5M
    expect(n(r.margin_pct)).toBeCloseTo((1800000 / 14500000) * 100, 6)
  })
  it('reserved and cancelled sales are not counted', async () => {
    const v = await vehicle()
    await q(`insert into sales (vehicle_id, price, status) values ($1, 9000000, 'reserved')`, [v.id])
    const r = await one(`select sale_value_tzs, profit_tzs from v_vehicles where id = $1`, [v.id])
    expect(n(r.sale_value_tzs)).toBe(0)
    expect(r.profit_tzs).toBeNull()
  })
  it('prevents two active sales for one vehicle', async () => {
    const v = await vehicle()
    await q(`insert into sales (vehicle_id, price, status) values ($1, 1, 'completed')`, [v.id])
    await expect(q(`insert into sales (vehicle_id, price, status) values ($1, 2, 'reserved')`, [v.id])).rejects.toThrow()
    await q(`insert into sales (vehicle_id, price, status) values ($1, 3, 'cancelled')`, [v.id]) // allowed
  })
})

describe('supplier payments', () => {
  it('derives paid / partial / unpaid from linked payments in the record currency', async () => {
    const v = await vehicle()
    const p = await one<{ id: string }>(`insert into vehicle_purchases (vehicle_id, currency, amount, rate) values ($1,'JPY',1000000,17) returning id`, [v.id])
    const status = async () => one(`select payment_status, balance_tzs from v_purchases where id = $1`, [p.id])
    expect((await status()).payment_status).toBe('unpaid')
    await q(`insert into payments (payment_date, direction, payment_type, related_type, related_id, currency, amount, rate) values (current_date,'out','vehicle_purchase','purchase',$1,'JPY',400000,18)`, [p.id])
    const s1 = await status()
    expect(s1.payment_status).toBe('partial')
    expect(n(s1.balance_tzs)).toBeCloseTo(17000000 * 0.6, 4) // valued at the purchase rate
    await q(`insert into payments (payment_date, direction, payment_type, related_type, related_id, currency, amount, rate) values (current_date,'out','vehicle_purchase','purchase',$1,'JPY',600000,16)`, [p.id])
    const s2 = await status()
    expect(s2.payment_status).toBe('paid')
    expect(Math.abs(n(s2.balance_tzs))).toBeLessThan(0.01) // no FX residue
  })
})

describe('investment & JPY wallet', () => {
  it('computes net PKR, JPY received, net JPY, fees and remaining JPY', async () => {
    const before = n((await one(`select dashboard_kpis() k`)).k && (await one<{ v: string }>(`select (dashboard_kpis()->'investment'->>'jpyRemaining') v`)).v)
    const i = await one(
      `insert into investments (txn_date, amount_pkr, bank_charges_pkr, rate_jpy_per_pkr, conversion_charges_jpy) values (current_date, 1000000, 2000, 0.53, 1500) returning *`,
    )
    expect(n(i.net_pkr)).toBe(998000)
    expect(n(i.jpy_received)).toBeCloseTo(528940, 6)
    expect(n(i.net_jpy)).toBeCloseTo(527440, 6)
    expect(n(i.fees_pkr_equiv)).toBeCloseTo(2000 + 1500 / 0.53, 3) // stored to 4 decimals
    await q(`insert into payments (payment_date, direction, payment_type, currency, amount, rate) values (current_date,'out','other','JPY',27440,17)`)
    const after = n((await one<{ v: string }>(`select (dashboard_kpis()->'investment'->>'jpyRemaining') v`)).v)
    expect(after - before).toBeCloseTo(527440 - 27440, 4)
  })
})

describe('general vs vehicle expenses', () => {
  it('keeps general expenses out of landed cost', async () => {
    const before = await one<{ v: string }>(`select (dashboard_kpis()->'costs'->>'landedAllVehicles') v`)
    await q(`insert into expenses (category_id, currency, amount) values ($1,'TZS',300000)`, [await category('Office Rent')])
    const after = await one<{ v: string; g: string }>(`select (dashboard_kpis()->'costs'->>'landedAllVehicles') v, (dashboard_kpis()->'sales'->>'generalExpenses') g`)
    expect(n(after.v)).toBe(n(before.v))
    expect(n(after.g)).toBeGreaterThanOrEqual(300000)
  })
  it('flags a vehicle category with no vehicle', async () => {
    const e = await one<{ id: string }>(`insert into expenses (category_id, currency, amount) values ($1,'TZS',1) returning id`, [await category('Customs / Duties')])
    expect(await one(`select 1 from v_needs_attention where entity_id = $1`, [e.id])).toBeTruthy()
  })
})

describe('audit log', () => {
  it('records creates and updates with the acting user', async () => {
    await q(`select set_config('app.user_id', '00000000-0000-0000-0000-000000000009', false)`)
    const v = await vehicle()
    await q(`update vehicles set color = 'RED' where id = $1`, [v.id])
    const rows = await q(`select action, actor_id from audit_logs where entity_id = $1 order by id`, [v.id])
    expect(rows.map(r => r.action)).toEqual(['create', 'update'])
    expect(rows[0].actor_id).toBe('00000000-0000-0000-0000-000000000009')
    const hist = await q(`select new_status from vehicle_status_history where vehicle_id = $1`, [v.id])
    expect(hist.length).toBe(1)
  })
})
