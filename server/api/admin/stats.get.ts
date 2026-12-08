import { useDb } from '../../db'
import { getAdminStats } from '../../services/admin'
import { requireAdmin } from '../../utils/admin-guard'
import { ok } from '../../utils/http'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  return ok(await getAdminStats(useDb()))
})
