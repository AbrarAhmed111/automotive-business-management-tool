/**
 * Apply all migrations (including the Supabase-only security migration) to
 * the database in DATABASE_URL.  Usage:  npm run db:migrate
 */
import postgres from 'postgres'
import { runMigrations } from '../src/lib/db/migrate'

async function main() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('Set DATABASE_URL (Supabase: Project Settings → Database → connection string).')
  const sql = postgres(url, { prepare: false, max: 1 })
  try {
    await runMigrations(
      {
        query: async <T>(text: string, params: unknown[] = []) => (await sql.unsafe(text, params as never[])) as unknown as T[],
        exec: async (text: string) => {
          await sql.unsafe(text)
        },
      },
      { includeSupabaseOnly: !process.env.SKIP_SUPABASE_MIGRATIONS },
    )
    console.log('Migrations applied.')
  } finally {
    await sql.end()
  }
}

main().catch(err => {
  console.error(err.message)
  process.exit(1)
})
