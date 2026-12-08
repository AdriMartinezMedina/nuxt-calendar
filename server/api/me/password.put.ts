import { useDb } from '../../db'
import { changePassword } from '../../services/account'
import { buildPasswordSchema } from '../../../shared/schemas/account'
import { enforceAuthRateLimit } from '../../utils/auth-guard'
import { ok, parseBody } from '../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  enforceAuthRateLimit(event, 'account')
  await changePassword(useDb(), user.id, await parseBody(event, buildPasswordSchema()))
  return ok(null)
})
