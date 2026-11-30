'use server'

import { revalidatePath } from 'next/cache'
import { tx } from '@/lib/db'
import { requireOwner } from '@/lib/auth/session'
import { applyImport, parseWorkbook, type Issue, type ImportSummary } from '@/lib/import'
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
      sample: { vehicles: { code: string; name: string; status: string; container: string | null }[] }
    }
  | { ok: false; error: string }

export async function previewImport(fd: FormData): Promise<PreviewResult> {
  try {
    await requireOwner()
    const parsed = await parseWorkbook(await readFile(fd))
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
    const parsed = await parseWorkbook(await readFile(fd))
    const summary = await tx(user.id, async q => {
      const s = await applyImport(q, parsed)
      await q.query(
        `insert into audit_logs (actor_id, action, entity_type, entity_code, after_data) values ($1, 'import', 'import', $2, $3::jsonb)`,
        [user.id, (fd.get('file') as File).name.slice(0, 100), JSON.stringify(s)],
      )
      return s
    })
    revalidatePath('/', 'layout')
    return { ok: true, summary }
  } catch (err) {
    return { ok: false, error: err instanceof Error && !('code' in err) ? err.message : toErrorMessage(err) }
  }
}
