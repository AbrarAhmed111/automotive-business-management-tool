'use server'

import { requireUser } from '@/lib/auth/session'
import { getFormOptions } from '@/lib/data'

export async function loadFormOptions() {
  await requireUser()
  return getFormOptions()
}
