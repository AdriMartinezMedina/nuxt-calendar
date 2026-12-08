import { useDb } from '../../../db'
import { getAdminCalendar } from '../../../services/admin'
import { requireAdmin } from '../../../utils/admin-guard'
import { ok } from '../../../utils/http'

export default defineEventHandler(async (event) => {
  const admin = await requireAdmin(event)
  return ok(await getAdminCalendar(useDb(), admin.id, getRouterParam(event, 'id')!))
})
