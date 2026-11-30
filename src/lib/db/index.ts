import 'server-only'
import path from 'node:path'
import fs from 'node:fs'
import { env } from '@/lib/env'
import { runMigrations } from './migrate'

export type Row = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

export interface Queryable {
  query<T = Row>(sql: string, params?: unknown[]): Promise<T[]>
}

interface Driver extends Queryable {
  exec(sql: string): Promise<void>
  transaction<T>(fn: (q: Queryable) => Promise<T>): Promise<T>
}

// Keep money as exact strings, dates as YYYY-MM-DD strings, timestamps as ISO strings.
const NUMERIC = 1700
const DATE = 1082
const TIMESTAMP = 1114
const TIMESTAMPTZ = 1184
const INT8 = 20
const toIso = (v: string) => {
  const d = new Date(v.includes('T') ? v : v.replace(' ', 'T'))
  return isNaN(d.getTime()) ? v : d.toISOString()
}

const BACKUP_FILE = 'pglite-snapshot.tar.gz'
const SNAPSHOT_DELAY_MS = 15_000

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function openPglite(dir: string, loadDataDir?: Blob): Promise<any> {
  const { PGlite } = await import('@electric-sql/pglite')
  fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true })
  const pg = new PGlite(dir, {
    loadDataDir,
    parsers: {
      [NUMERIC]: (v: string) => v,
      [DATE]: (v: string) => v,
      [TIMESTAMP]: toIso,
      [TIMESTAMPTZ]: toIso,
      [INT8]: (v: string) => Number(v),
    },
  })
  await pg.waitReady
  return pg
}

/**
 * Local embedded database. An embedded database can be left unreadable if the process is killed
 * mid-write, so: close cleanly on shutdown signals, keep a consistent snapshot a few seconds after
 * every change, and restore that snapshot automatically if the folder will not open.
 */
async function createPglite(): Promise<Driver> {
  const dataDir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), env.dataDir)
  const dir = path.join(dataDir, 'pglite')
  const backup = path.join(dataDir, BACKUP_FILE)
  let pg
  try {
    pg = await openPglite(dir)
  } catch (err) {
    if (!fs.existsSync(/*turbopackIgnore: true*/ backup)) {
      throw new Error(
        `Local database in ${dir} could not be opened (${(err as Error).message}). ` +
          'No snapshot to restore. Move that folder away to start with an empty database.',
      )
    }
    const broken = `${dir}-broken-${new Date().toISOString().replace(/[:.]/g, '-')}`
    fs.renameSync(/*turbopackIgnore: true*/ dir, broken)
    const snapshot = new Blob([fs.readFileSync(/*turbopackIgnore: true*/ backup)])
    pg = await openPglite(dir, snapshot)
    console.warn(`[db] Local database could not be opened; restored the last snapshot. Broken copy kept at ${broken}`)
  }

  let timer: NodeJS.Timeout | null = null
  let writing = Promise.resolve()
  const snapshot = () => {
    writing = writing
      .then(async () => {
        const blob = await pg.dumpDataDir('gzip')
        const tmp = `${backup}.tmp`
        fs.writeFileSync(/*turbopackIgnore: true*/ tmp, Buffer.from(await blob.arrayBuffer()))
        fs.renameSync(/*turbopackIgnore: true*/ tmp, backup)
      })
      .catch(e => console.warn('[db] snapshot failed:', (e as Error).message))
  }
  const scheduleSnapshot = () => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(snapshot, SNAPSHOT_DELAY_MS)
    timer.unref()
  }
  scheduleSnapshot()

  let closing = false
  const shutdown = (signal: NodeJS.Signals) => {
    if (closing) return
    closing = true
    pg.close()
      .catch(() => {})
      .finally(() => process.kill(process.pid, signal))
  }
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'] as const) process.once(sig, () => shutdown(sig))

  const isWrite = (sql: string) => !/^\s*(select|with\s[^;]*select(?![^;]*(insert|update|delete)))/i.test(sql)
  return {
    async query<T>(sql: string, params: unknown[] = []) {
      const rows = (await pg.query(sql, params)).rows as T[]
      if (isWrite(sql)) scheduleSnapshot()
      return rows
    },
    async exec(sql: string) {
      await pg.exec(sql)
      scheduleSnapshot()
    },
    async transaction<T>(fn: (q: Queryable) => Promise<T>) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await pg.transaction(async (tx: any) =>
        fn({
          async query<R>(sql: string, params: unknown[] = []) {
            return (await tx.query(sql, params)).rows as R[]
          },
        }),
      )
      scheduleSnapshot()
      return result as T
    },
  }
}

async function createPostgres(): Promise<Driver> {
  const { default: postgres } = await import('postgres')
  const passthrough = (oid: number) => ({
    to: oid,
    from: [oid],
    serialize: (x: unknown) => String(x),
    parse: (x: string) => x,
  })
  const sql = postgres(env.databaseUrl, {
    prepare: false, // required for Supabase transaction pooler
    max: 5,
    idle_timeout: 20,
    types: {
      numeric: passthrough(NUMERIC),
      date: passthrough(DATE),
      timestamptz: { ...passthrough(TIMESTAMPTZ), parse: toIso },
      timestamp: { ...passthrough(TIMESTAMP), parse: toIso },
      int8: { to: INT8, from: [INT8], serialize: (x: unknown) => String(x), parse: (x: string) => Number(x) },
    },
  })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const wrap = (s: any): Queryable => ({
    async query<T>(text: string, params: unknown[] = []) {
      return (await s.unsafe(text, params)) as T[]
    },
  })
  return {
    ...wrap(sql),
    async exec(text: string) {
      await sql.unsafe(text)
    },
    async transaction<T>(fn: (q: Queryable) => Promise<T>) {
      return (await sql.begin(tx => fn(wrap(tx)))) as T
    },
  }
}

const g = globalThis as unknown as { __abdDb?: Promise<Driver> }

export function getDb(): Promise<Driver> {
  if (!g.__abdDb) {
    g.__abdDb = (async () => {
      const driver = env.databaseUrl ? await createPostgres() : await createPglite()
      // Local database migrates itself. Hosted databases are migrated with
      // `npm run db:migrate` (or `supabase db push`), unless AUTO_MIGRATE=true.
      if (!env.databaseUrl || process.env.AUTO_MIGRATE === 'true') {
        await runMigrations(driver, { includeSupabaseOnly: false })
      }
      return driver
    })().catch(err => {
      g.__abdDb = undefined
      throw err
    })
  }
  return g.__abdDb
}

export async function query<T = Row>(sql: string, params?: unknown[]): Promise<T[]> {
  return (await getDb()).query<T>(sql, params)
}

export async function one<T = Row>(sql: string, params?: unknown[]): Promise<T | null> {
  const rows = await query<T>(sql, params)
  return rows[0] ?? null
}

/** Run statements in one transaction, attributing changes to the user (audit log). */
export async function tx<T>(userId: string | null, fn: (q: Queryable) => Promise<T>): Promise<T> {
  const db = await getDb()
  return db.transaction(async q => {
    if (userId) await q.query(`select set_config('app.user_id', $1, true)`, [userId])
    return fn(q)
  })
}
