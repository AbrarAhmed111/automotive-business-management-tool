import { NextResponse } from 'next/server'
import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { getUser } from '@/lib/auth/session'
import { tx, one } from '@/lib/db'
import { putFile, sniffMime } from '@/lib/storage'
import { ALLOWED_UPLOAD_TYPES, MAX_UPLOAD_BYTES, DOCUMENT_CATEGORIES } from '@/lib/constants'

const ENTITY_TABLES: Record<string, string> = {
  vehicle: 'vehicles',
  container: 'containers',
  purchase: 'vehicle_purchases',
  expense: 'expenses',
  sale: 'sales',
  payment: 'payments',
  investment: 'investments',
  supplier: 'suppliers',
  buyer: 'buyers',
}
const UUID_RE = /^[0-9a-f-]{36}$/i
const MAX_FILES = 20

export async function POST(req: Request) {
  const user = await getUser()
  if (!user || user.role !== 'owner') return NextResponse.json({ error: 'Not signed in' }, { status: 401 })

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return NextResponse.json({ error: 'Invalid upload' }, { status: 400 })
  }
  const entityType = String(form.get('entity_type') ?? '')
  const entityId = String(form.get('entity_id') ?? '')
  const categoryRaw = String(form.get('category') ?? '')
  const files = form.getAll('files').filter((f): f is File => f instanceof File)

  const table = ENTITY_TABLES[entityType]
  if (!table || !UUID_RE.test(entityId)) return NextResponse.json({ error: 'Invalid record' }, { status: 400 })
  if (!files.length) return NextResponse.json({ error: 'No files selected' }, { status: 400 })
  if (files.length > MAX_FILES) return NextResponse.json({ error: `Upload at most ${MAX_FILES} files at once` }, { status: 400 })
  const exists = await one(`select 1 from ${table} where id = $1 and archived_at is null`, [entityId])
  if (!exists) return NextResponse.json({ error: 'Record not found' }, { status: 404 })

  const results: { name: string; ok: boolean; error?: string }[] = []
  for (const file of files) {
    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      results.push({ name: file.name, ok: false, error: 'File must be between 1 byte and 15 MB' })
      continue
    }
    const buf = Buffer.from(await file.arrayBuffer())
    const mime = sniffMime(buf, file.type)
    if (!mime || !(ALLOWED_UPLOAD_TYPES as readonly string[]).includes(mime)) {
      results.push({ name: file.name, ok: false, error: 'Unsupported file type' })
      continue
    }
    const category =
      DOCUMENT_CATEGORIES.some(c => c.value === categoryRaw) ? categoryRaw : mime.startsWith('image/') ? 'photo' : 'other'
    const safeName = file.name.replace(/[^\w.\- ()]/g, '_').slice(0, 150) || 'file'
    const storagePath = `${entityType}/${entityId}/${randomUUID()}`
    try {
      await putFile(storagePath, buf, mime)
      await tx(user.id, q =>
        q.query(
          `insert into documents (entity_type, entity_id, storage_path, file_name, mime_type, size_bytes, category, uploaded_by, is_primary)
           values ($1, $2, $3, $4, $5, $6, $7, $8,
             $5 like 'image/%' and not exists (select 1 from documents where entity_type = $1 and entity_id = $2 and is_primary))`,
          [entityType, entityId, storagePath, safeName, mime, buf.length, category, user.id],
        ),
      )
      results.push({ name: file.name, ok: true })
    } catch (err) {
      console.error('[upload]', (err as Error).message)
      results.push({ name: file.name, ok: false, error: 'Could not save file' })
    }
  }
  revalidatePath('/', 'layout')
  return NextResponse.json({ results })
}
