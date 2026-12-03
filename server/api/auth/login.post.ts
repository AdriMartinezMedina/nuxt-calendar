import { useDb } from '../../db'
import { verifyCredentials } from '../../services/auth'
import { buildLoginSchema } from '../../../shared/schemas/auth'
import { enforceAuthRateLimit } from '../../utils/auth-guard'
import { ok, parseBody } from '../../utils/http'

export default defineEventHandler(async (event) => {
  enforceAuthRateLimit(event, 'login')
  const { email, password } = await parseBody(event, buildLoginSchema())
  const user = await verifyCredentials(useDb(), email, password)
  await setUserSession(event, { user })
  return ok(user)
})
