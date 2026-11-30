import 'server-only'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { env, supabaseStorageEnabled } from '@/lib/env'

const BUCKET = 'documents'

function localPath(storagePath: string) {
  const base = path.resolve(/*turbopackIgnore: true*/ process.cwd(), env.dataDir, 'uploads')
  const full = path.resolve(base, storagePath)
  if (!full.startsWith(base + path.sep)) throw new Error('Invalid path')
  return full
}

/** Secret key if configured; otherwise the signed-in owner's session (storage policies apply). */
async function admin() {
  if (env.supabaseServiceKey) {
    return createClient(env.supabaseUrl, env.supabaseServiceKey, { auth: { persistSession: false } })
  }
  const { createSupabaseServerClient } = await import('@/lib/auth/supabase')
  return createSupabaseServerClient()
}

export async function putFile(storagePath: string, data: Buffer, contentType: string) {
  if (supabaseStorageEnabled()) {
    const { error } = await (await admin()).storage.from(BUCKET).upload(storagePath, data, { contentType, upsert: false })
    if (error) throw new Error(`Upload failed: ${error.message}`)
    return
  }
  const full = localPath(storagePath)
  await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(full), { recursive: true })
  await fs.writeFile(/*turbopackIgnore: true*/ full, data)
}

/** Returns either the bytes (local) or a short-lived signed URL (Supabase). */
export async function getFile(storagePath: string): Promise<{ data: Buffer } | { url: string }> {
  if (supabaseStorageEnabled()) {
    const { data, error } = await (await admin()).storage.from(BUCKET).createSignedUrl(storagePath, 60)
    if (error || !data) throw new Error('File not available')
    return { url: data.signedUrl }
  }
  return { data: await fs.readFile(/*turbopackIgnore: true*/ localPath(storagePath)) }
}

export async function removeFile(storagePath: string) {
  if (supabaseStorageEnabled()) {
    await (await admin()).storage.from(BUCKET).remove([storagePath])
    return
  }
  await fs.rm(/*turbopackIgnore: true*/ localPath(storagePath), { force: true })
}

/** Detect the real file type from its first bytes; never trust the extension alone. */
export function sniffMime(buf: Buffer, declared: string): string | null {
  const hex = buf.subarray(0, 12).toString('hex')
  if (hex.startsWith('ffd8ff')) return 'image/jpeg'
  if (hex.startsWith('89504e470d0a1a0a')) return 'image/png'
  if (hex.startsWith('52494646') && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp'
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii')
    if (/heic|heix|mif1|msf1|hevc/.test(brand)) return 'image/heic'
  }
  if (buf.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf'
  if (hex.startsWith('504b0304')) {
    if (declared.includes('spreadsheetml') || declared.includes('wordprocessingml')) return declared
    return null
  }
  if (hex.startsWith('d0cf11e0a1b11ae1')) {
    if (declared === 'application/msword' || declared === 'application/vnd.ms-excel') return declared
    return null
  }
  if (declared === 'text/plain' && !buf.subarray(0, 4096).includes(0)) return 'text/plain'
  return null
}
