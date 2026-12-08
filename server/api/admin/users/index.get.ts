import { useDb } from '../../../db'
import { listAdminUsers } from '../../../services/admin'
import { adminEmails, requireAdmin } from '../../../utils/admin-guard'
import { ok } from '../../../utils/http'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  return ok(await listAdminUsers(useDb(), adminEmails()))
})
