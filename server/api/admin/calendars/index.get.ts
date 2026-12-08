import { useDb } from '../../../db'
import { listAdminCalendars } from '../../../services/admin'
import { requireAdmin } from '../../../utils/admin-guard'
import { ok } from '../../../utils/http'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  return ok(await listAdminCalendars(useDb()))
})
