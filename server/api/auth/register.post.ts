import { useDb } from '../../db'
import { registerUser } from '../../services/auth'
import { buildRegisterSchema } from '../../../shared/schemas/auth'
import { enforceAuthRateLimit } from '../../utils/auth-guard'
import { ok, parseBody } from '../../utils/http'

export default defineEventHandler(async (event) => {
  enforceAuthRateLimit(event, 'register')
  const input = await parseBody(event, buildRegisterSchema())
  const user = await registerUser(useDb(), input)
  await setUserSession(event, { user })
  setResponseStatus(event, 201)
  return ok(user)
})
