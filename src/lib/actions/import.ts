'use server'

import { revalidatePath } from 'next/cache'
import { getDb, tx } from '@/lib/db'
import { requireOwner } from '@/lib/auth/session'
import { applyImport, duplicateCounts, findDuplicates, parseWorkbook, DUPLICATE_MODES, type DuplicateMode, type Entity, type Issue, type ImportSummary } from '@/lib/import'
import { toErrorMessage } from './helpers'

const MAX = 20 * 1024 * 1024

async function readFile(fd: FormData) {
  const file = fd.get('file')
  if (!(file instanceof File)) throw new Error('Choose the Excel workbook (.xlsx) to import.')
  if (!/\.xlsx$/i.test(file.name)) throw new Error('Only .xlsx workbooks are supported.')
  if (file.size > MAX) throw new Error('The file is larger than 20 MB.')
  const buf = await file.arrayBuffer()
  // xlsx files are zip archives
  const head = new Uint8Array(buf.slice(0, 4))
  if (!(head[0] === 0x50 && head[1] === 0x4b)) throw new Error('This file is not a valid .xlsx workbook.')
  return buf
}

export type PreviewResult =
  | {
      ok: true
      counts: Record<string, number>
      issues: Issue[]
      /** Per sheet: rows in the file and how many are already in the app. */
      duplicates: { entity: Entity; total: number; existing: number }[]
      sample: { vehicles: { code: string; name: string; status: string; container: string | null }[] }
    }
  | { ok: false; error: string }

export async function previewImport(fd: FormData): Promise<PreviewResult> {
  try {
    await requireOwner()
    const parsed = await parseWorkbook(await readFile(fd))
    const duplicates = duplicateCounts(parsed, await findDuplicates(await getDb(), parsed))
    return {
      ok: true,
      counts: {
        Vehicles: parsed.vehicles.length,
        Containers: parsed.containers.length,
        Purchases: parsed.purchases.length,
        Expenses: parsed.expenses.length,
        Investments: parsed.investments.length,
        Sales: parsed.sales.length,
        Payments: parsed.payments.length,
        'Expense categories': parsed.categories.length,
      },
      issues: parsed.issues,
      duplicates,
      sample: {
        vehicles: parsed.vehicles.slice(0, 50).map(v => ({
          code: v.code,
          name: `${v.make} ${v.model}${v.year ? ' ' + v.year : ''}`,
          status: v.status,
          container: v.container_code,
        })),
      },
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error && !('code' in err) ? err.message : toErrorMessage(err) }
  }
}

export async function runImport(fd: FormData): Promise<{ ok: true; summary: ImportSummary } | { ok: false; error: string }> {
  try {
    const user = await requireOwner()
    const mode = String(fd.get('mode') ?? 'skip') as DuplicateMode
    if (!DUPLICATE_MODES.includes(mode)) throw new Error('Choose what to do with records that already exist.')
    const parsed = await parseWorkbook(await readFile(fd))
    const summary = await tx(user.id, async q => {
      const s = await applyImport(q, parsed, mode)
      await q.query(
        `insert into audit_logs (actor_id, action, entity_type, entity_code, after_data) values ($1, 'import', 'import', $2, $3::jsonb)`,
        [user.id, (fd.get('file') as File).name.slice(0, 100), JSON.stringify({ mode, ...s })],
      )
      return s
    })
    revalidatePath('/', 'layout')
    return { ok: true, summary }
  } catch (err) {
    return { ok: false, error: err instanceof Error && !('code' in err) ? err.message : toErrorMessage(err) }
  }
}
