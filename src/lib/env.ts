import 'server-only'

/**
 * Runtime configuration.
 *
 * Database
 *   DATABASE_URL set   -> PostgreSQL (e.g. Supabase connection string)
 *   DATABASE_URL unset -> embedded PGlite database stored in .data/pglite
 *
 * Auth
 *   AUTH_PROVIDER=supabase -> Supabase Auth (needs NEXT_PUBLIC_SUPABASE_URL/ANON_KEY)
 *   AUTH_PROVIDER=local    -> built-in owner login (password hash in profiles)
 *
 * Storage
 *   Supabase auth provider + SUPABASE_SERVICE_ROLE_KEY -> Supabase Storage
 *   otherwise -> local folder .data/uploads
 */
export const env = {
  databaseUrl: process.env.DATABASE_URL || '',
  authProvider: (process.env.AUTH_PROVIDER === 'supabase' ? 'supabase' : 'local') as
    | 'supabase'
    | 'local',
  authSecret: process.env.AUTH_SECRET || '',
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '',
  supabaseServiceKey: process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
  dataDir: process.env.LOCAL_DATA_DIR || '.data',
  isProd: process.env.NODE_ENV === 'production',
}

export const supabaseStorageEnabled = () => env.authProvider === 'supabase' && !!env.supabaseUrl
