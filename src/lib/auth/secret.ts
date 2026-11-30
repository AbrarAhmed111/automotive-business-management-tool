import 'server-only'
import fs from 'node:fs'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import { env } from '@/lib/env'

let cached: Uint8Array | null = null

/** Secret for signing local session cookies. AUTH_SECRET in production; generated file in dev. */
export function getAuthSecret(): Uint8Array {
  if (cached) return cached
  let secret = env.authSecret
  if (!secret) {
    if (env.isProd) throw new Error('AUTH_SECRET must be set in production')
    const file = path.resolve(/*turbopackIgnore: true*/ process.cwd(), env.dataDir, 'auth-secret')
    if (fs.existsSync(/*turbopackIgnore: true*/ file)) secret = fs.readFileSync(/*turbopackIgnore: true*/ file, 'utf8').trim()
    else {
      fs.mkdirSync(/*turbopackIgnore: true*/ path.dirname(file), { recursive: true })
      secret = randomBytes(32).toString('base64url')
      fs.writeFileSync(/*turbopackIgnore: true*/ file, secret, { mode: 0o600 })
    }
  }
  cached = new TextEncoder().encode(secret)
  return cached
}
