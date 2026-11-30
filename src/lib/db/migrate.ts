import fs from 'node:fs'
import path from 'node:path'

interface MigrationTarget {
  query<T>(sql: string, params?: unknown[]): Promise<T[]>
  exec(sql: string): Promise<void>
}

export async function runMigrations(
  db: MigrationTarget,
  opts: { includeSupabaseOnly: boolean; dir?: string },
) {
  const dir = opts.dir ?? path.resolve(/*turbopackIgnore: true*/ process.cwd(), 'supabase', 'migrations')
  await db.exec(
    `create table if not exists app_migrations (name text primary key, applied_at timestamptz not null default now())`,
  )
  const done = new Set(
    (await db.query<{ name: string }>(`select name from app_migrations`)).map(r => r.name),
  )
  const files = fs
    .readdirSync(/*turbopackIgnore: true*/ dir)
    .filter(f => f.endsWith('.sql'))
    .sort()
  for (const file of files) {
    if (done.has(file)) continue
    const sql = fs.readFileSync(/*turbopackIgnore: true*/ path.join(dir, file), 'utf8')
    if (sql.startsWith('-- @supabase-only') && !opts.includeSupabaseOnly) continue
    try {
      await db.exec(
        `begin;\n${sql}\n;insert into app_migrations(name) values ('${file.replace(/'/g, "''")}');\ncommit;`,
      )
    } catch (err) {
      await db.exec('rollback').catch(() => {})
      throw new Error(`Migration ${file} failed: ${(err as Error).message}`)
    }
  }
}
