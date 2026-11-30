/**
 * Local mode only: reset the owner password in the embedded database.
 * Stop `npm run dev` / `npm start` first (the database folder is single-user).
 *
 *   npm run owner:reset-password -- owner@example.com "new long password"
 */
import path from 'node:path'
import { randomBytes, scryptSync } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'

async function main() {
  const [email, password] = process.argv.slice(2)
  if (!email || !password || password.length < 10) {
    console.error('Usage: npm run owner:reset-password -- <email> "<new password, 10+ characters>"')
    process.exit(1)
  }
  const dir = path.resolve(process.cwd(), process.env.LOCAL_DATA_DIR || '.data', 'pglite')
  const db = new PGlite(dir)
  const salt = randomBytes(16)
  const hash = `scrypt$${salt.toString('base64')}$${scryptSync(password, salt, 64).toString('base64')}`
  const res = await db.query(`update profiles set password_hash = $2, is_active = true where lower(email) = lower($1) returning id`, [email, hash])
  await db.close()
  if (!res.rows.length) {
    console.error(`No account with email ${email}.`)
    process.exit(1)
  }
  console.log('Password updated. Start the app and sign in.')
}

main().catch(err => {
  console.error(err.message)
  process.exit(1)
})
