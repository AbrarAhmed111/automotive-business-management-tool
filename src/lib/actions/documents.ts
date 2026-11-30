'use server'

import { tx } from '@/lib/db'
import { removeFile } from '@/lib/storage'
import { simpleMutate, UserError } from './helpers'

export async function deleteDocument(id: string) {
  return simpleMutate(async user => {
    const path = await tx(user.id, async q => {
      const [d] = await q.query<{ storage_path: string; file_name: string; entity_type: string; entity_id: string }>(
        `delete from documents where id = $1 returning storage_path, file_name, entity_type, entity_id`,
        [id],
      )
      if (!d) throw new UserError('Document not found')
      await q.query(
        `insert into audit_logs (actor_id, action, entity_type, entity_id, before_data) values ($1, 'delete', 'documents', $2, $3::jsonb)`,
        [user.id, id, JSON.stringify(d)],
      )
      return d.storage_path
    })
    await removeFile(path).catch(() => {})
    return { id }
  }, 'File removed')
}

export async function setPrimaryPhoto(id: string) {
  return simpleMutate(async user =>
    tx(user.id, async q => {
      const [d] = await q.query<{ entity_type: string; entity_id: string }>(
        `select entity_type, entity_id from documents where id = $1 and mime_type like 'image/%'`,
        [id],
      )
      if (!d) throw new UserError('Photo not found')
      await q.query(`update documents set is_primary = (id = $3) where entity_type = $1 and entity_id = $2`, [
        d.entity_type,
        d.entity_id,
        id,
      ])
      return { id }
    }),
  'Main photo set')
}
