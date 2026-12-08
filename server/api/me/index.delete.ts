import { useDb } from '../../db'
import { deleteAccount } from '../../services/account'
import { buildDeleteAccountSchema } from '../../../shared/schemas/account'
import { enforceAuthRateLimit } from '../../utils/auth-guard'
import { ok, parseBody } from '../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  enforceAuthRateLimit(event, 'account')
  const { confirm } = await parseBody(event, buildDeleteAccountSchema())
  await deleteAccount(useDb(), user.id, confirm)
  await clearUserSession(event)
  return ok(null)
})
