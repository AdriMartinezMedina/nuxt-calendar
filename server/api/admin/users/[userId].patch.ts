import { useDb } from '../../../db'
import { setUserRole } from '../../../services/admin'
import { adminUserRoleSchema } from '../../../../shared/schemas/admin'
import { adminEmails, requireAdmin } from '../../../utils/admin-guard'
import { ok, parseBody } from '../../../utils/http'

export default defineEventHandler(async (event) => {
  const admin = await requireAdmin(event)
  const { role } = await parseBody(event, adminUserRoleSchema)
  return ok(
    await setUserRole(useDb(), admin.id, getRouterParam(event, 'userId')!, role, adminEmails()),
  )
})
