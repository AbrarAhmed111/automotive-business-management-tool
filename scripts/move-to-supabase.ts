/**
 * One-time move of the local embedded database (.data/pglite) and uploaded documents
 * (.data/uploads) into the Supabase project in DATABASE_URL.
 *
 *   Stop the app first (the local database folder is single-user), then:
 *   npm run db:migrate
 *   npm run move-to-supabase -- [--owner-password "<password>"] [--force]
 *
 * - Refuses to run if Supabase already holds business data, unless --force (which replaces it).
 * - The local owner becomes the Supabase Auth user with the same email. If that user does not
 *   exist yet and --owner-password is given, it is created (email confirmed). If it already
 *   exists, all "who did this" references are re-pointed to its id.
 * - Documents are uploaded to the private "documents" bucket under the same paths.
 */
import fs from 'node:fs'
import path from 'node:path'
import postgres from 'postgres'
import { PGlite } from '@electric-sql/pglite'
import { createClient } from '@supabase/supabase-js'

// Parents before children, so foreign keys are satisfied while inserting.
const TABLES = [
  'profiles',
  'business_settings',
  'code_counters',
  'currencies',
  'lookups',
  'vehicle_statuses',
  'expense_categories',
  'suppliers',
  'buyers',
  'containers',
  'vehicles',
  'vehicle_status_history',
  'vehicle_purchases',
  'expenses',
  'investments',
  'sales',
  'payments',
  'documents',
  'audit_logs',
]
const USER_COLUMNS = ['created_by', 'updated_by', 'changed_by', 'uploaded_by', 'actor_id']

function arg(name: string) {
  const i = process.argv.indexOf(name)
  return i > -1 ? process.argv[i + 1] : undefined
}

async function main() {
  const url = process.env.DATABASE_URL
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !supabaseUrl || !secret) {
    throw new Error('Set DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local first.')
  }
  const force = process.argv.includes('--force')
  const ownerPassword = arg('--owner-password')
  const dataDir = path.resolve(process.cwd(), process.env.LOCAL_DATA_DIR || '.data')

  const local = new PGlite(path.join(dataDir, 'pglite'))
  await local.waitReady
  const remote = postgres(url, { prepare: false, max: 1, onnotice: () => {} })
  const admin = createClient(supabaseUrl, secret, { auth: { persistSession: false, autoRefreshToken: false } })

  try {
    const [{ n }] = await remote`select (select count(*) from vehicles) + (select count(*) from profiles) +
      (select count(*) from containers) + (select count(*) from payments) as n`
    if (Number(n) > 0 && !force) {
      throw new Error('Supabase already has business data. Re-run with --force to replace it.')
    }

    // --- Owner account -------------------------------------------------------------
    const owners = (await local.query<{ id: string; email: string; full_name: string | null }>(
      `select id, email, full_name from profiles where role = 'owner' order by created_at`,
    )).rows
    const idMap = new Map<string, string>()
    for (const owner of owners) {
      const { data: list, error } = await admin.auth.admin.listUsers({ perPage: 1000 })
      if (error) throw new Error(`Supabase Auth: ${error.message}`)
      const found = list.users.find(u => u.email?.toLowerCase() === owner.email.toLowerCase())
      if (found) {
        if (found.id !== owner.id) idMap.set(owner.id, found.id)
        console.log(`Owner ${owner.email}: using existing Supabase Auth user.`)
      } else if (ownerPassword) {
        const { error: e } = await admin.auth.admin.createUser({
          id: owner.id,
          email: owner.email,
          password: ownerPassword,
          email_confirm: true,
          user_metadata: { full_name: owner.full_name },
        })
        if (e) throw new Error(`Could not create Supabase Auth user: ${e.message}`)
        console.log(`Owner ${owner.email}: created Supabase Auth user.`)
      } else {
        console.warn(
          `Owner ${owner.email}: no Supabase Auth user yet. Create one with this email ` +
            '(or re-run with --owner-password) before signing in.',
        )
      }
    }
    const remap = (v: unknown) => (typeof v === 'string' && idMap.has(v) ? idMap.get(v)! : v)

    // --- Data ----------------------------------------------------------------------
    await remote.begin(async sql => {
      await sql.unsafe(`truncate ${TABLES.join(', ')} restart identity cascade`)
      for (const table of TABLES) {
        // Only real columns: generated ones are recalculated by the database.
        const cols = (
          await sql<{ name: string }[]>`
            select a.attname as name from pg_attribute a
            where a.attrelid = ${'public.' + table}::regclass and a.attnum > 0
              and not a.attisdropped and a.attgenerated = ''
            order by a.attnum`
        ).map(c => c.name)
        const rows = (await local.query<Record<string, unknown>>(`select ${cols.join(', ')} from ${table}`)).rows
        if (!rows.length) continue
        for (const row of rows) {
          for (const c of USER_COLUMNS) if (c in row) row[c] = remap(row[c])
          if (table === 'profiles') {
            row.id = remap(row.id)
            row.password_hash = null // Supabase Auth handles passwords
          }
        }
        const list = cols.map(c => `"${c}"`).join(', ')
        const identity = table === 'audit_logs' ? 'overriding system value' : ''
        // Skip audit/code/updated_at triggers so history and timestamps are copied as-is.
        await sql.unsafe(`alter table ${table} disable trigger user`)
        for (let i = 0; i < rows.length; i += 500) {
          await sql.unsafe(
            `insert into ${table} (${list}) ${identity}
             select ${list} from jsonb_populate_recordset(null::${table}, $1::jsonb)`,
            [JSON.stringify(rows.slice(i, i + 500))] as never[],
          )
        }
        await sql.unsafe(`alter table ${table} enable trigger user`)
        console.log(`${table}: ${rows.length}`)
      }
      await sql.unsafe(
        `select setval(pg_get_serial_sequence('audit_logs', 'id'), coalesce((select max(id) from audit_logs), 0) + 1, false)`,
      )
    })

    // --- Documents -----------------------------------------------------------------
    const docs = (await local.query<{ storage_path: string; mime_type: string }>(
      `select storage_path, mime_type from documents`,
    )).rows
    let uploaded = 0
    for (const d of docs) {
      const file = path.join(dataDir, 'uploads', d.storage_path)
      if (!fs.existsSync(file)) {
        console.warn(`Missing local file, skipped: ${d.storage_path}`)
        continue
      }
      const { error } = await admin.storage
        .from('documents')
        .upload(d.storage_path, fs.readFileSync(file), { contentType: d.mime_type, upsert: true })
      if (error) throw new Error(`Upload ${d.storage_path}: ${error.message}`)
      uploaded++
    }
    console.log(`documents uploaded: ${uploaded}/${docs.length}`)
    console.log('Done. Set AUTH_PROVIDER=supabase and start the app.')
  } finally {
    await local.close()
    await remote.end()
  }
}

main().catch(err => {
  console.error(err.message)
  process.exit(1)
})
